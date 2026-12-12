import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { expireApplications } from '../applications/lifecycle.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import {
  addValidatedId,
  createCompanyWithRoles,
  createUser,
  deleteRun,
  runId,
} from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('applications');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });
const DAY = 24 * 60 * 60 * 1000;

// Un candidat par groupe de tests : la limite de 10 demandes par heure et par compte s'applique.
type Who =
  'OWNER' | 'MANAGER' | 'PARTNER' | 'OUTSIDER' | 'CANDIDATE' | 'CANDIDATE2' | 'DECIDED' | 'SELF';
const tokens = {} as Record<Who, string>;
const emails = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let slug = '';

const req = (method: string, url: string, who: Who | null, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
  });

let unitCounter = 0;
const newUnit = () =>
  prisma.unit.create({
    data: { siteId, reference: `B${++unitCounter}`, monthlyRentCents: 8500, depositCents: 8500 },
  });

const applicant = {
  firstName: 'Lucas',
  lastName: 'Moreau',
  phone: '06 12 34 56 78',
  paymentPreference: 'TRANSFER',
};
const apply = (unitId: string, who: Who = 'CANDIDATE', extra: object = {}) =>
  req('POST', `/public/sites/${slug}/applications`, who, { unitId, ...applicant, ...extra });

const unitStatus = async (id: string) =>
  (await prisma.unit.findUniqueOrThrow({ where: { id } })).status;

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Box Saint-Michel',
      address: '1 rue du Test',
      publicSlug: `bsm-${run}`,
      isPublic: true,
    },
  });
  siteId = site.id;
  slug = site.publicSlug;
  await app.ready();
  const all = {
    ...users,
    CANDIDATE: await createUser(prisma, `candidat-${run}@example.test`),
    CANDIDATE2: await createUser(prisma, `candidat2-${run}@example.test`),
    DECIDED: await createUser(prisma, `decide-${run}@example.test`),
    SELF: await createUser(prisma, `moi-${run}@example.test`),
  };
  for (const who of Object.keys(all) as Who[]) {
    tokens[who] = app.jwt.sign({ sub: all[who].id }, { expiresIn: 600 });
    emails[who] = all[who].email;
  }
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère A4 : une demande crée un locataire, passe le box en attente et expire seule au bout de 7 jours', () => {
  it('crée le locataire, passe le box en attente, prévient le propriétaire, puis expire', async () => {
    const unit = await newUnit();
    mailer.sent.length = 0;
    const res = await apply(unit.id, 'CANDIDATE', { message: 'Pour des cartons.' });
    expect(res.statusCode).toBe(201);
    const application = res.json();
    expect(application).toMatchObject({
      status: 'PENDING',
      mode: 'REQUEST',
      unit: { reference: unit.reference },
    });
    expect(
      new Date(application.expiresAt).getTime() - new Date(application.createdAt).getTime(),
    ).toBe(7 * DAY);

    const tenant = await prisma.tenant.findUniqueOrThrow({
      where: { companyId_email: { companyId, email: emails.CANDIDATE } },
    });
    expect(tenant).toMatchObject({
      firstName: 'Lucas',
      lastName: 'Moreau',
      paymentPreference: 'TRANSFER',
      ibanEncrypted: null,
    });
    expect(await unitStatus(unit.id)).toBe('PENDING');
    // Propriétaire et gestionnaire prévenus, pas l'associé.
    expect(mailer.sent.map((m) => m.to).sort()).toEqual([emails.MANAGER, emails.OWNER].sort());
    expect(mailer.sent[0]!.subject).toBe(`Nouvelle demande pour le box ${unit.reference}`);
    expect(mailer.sent[0]!.text).toMatch(/Sans réponse, la demande expire le \d+ \S+\./);
    // Le bouton « Voir la demande » ouvre la page Demandes du site web sur cette demande.
    expect(mailer.sent[0]!.text).toContain(
      `/gestion/${companyId}/demandes?demande=${application.id}`,
    );

    // Une pièce déposée, pour vérifier qu'elle est programmée pour suppression.
    await prisma.document.create({
      data: {
        companyId,
        applicationId: application.id,
        type: 'ID_DOCUMENT',
        fileKey: `id-${run}`,
        mimeType: 'image/jpeg',
        sizeBytes: 1,
        reviewStatus: 'PENDING',
      },
    });

    // 6 jours plus tard : rien ne bouge. 7 jours : la tâche planifiée l'expire.
    const created = new Date(application.createdAt).getTime();
    await expireApplications(prisma, new Date(created + 6 * DAY));
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).status,
    ).toBe('PENDING');
    await expireApplications(prisma, new Date(created + 7 * DAY));
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).status,
    ).toBe('EXPIRED');
    expect(await unitStatus(unit.id)).toBe('FREE');
    const doc = await prisma.document.findUniqueOrThrow({ where: { fileKey: `id-${run}` } });
    expect(doc.deleteAfter!.getTime() - (created + 7 * DAY)).toBe(30 * DAY);
    // Relancer la tâche ne change rien.
    expect(await expireApplications(prisma, new Date(created + 8 * DAY))).toBe(0);
  });
});

describe('demande depuis la page publique', () => {
  it('page publique : site publié seulement, box libres seulement, sans données privées', async () => {
    const free = await newUnit();
    const taken = await newUnit();
    await prisma.unit.update({
      where: { id: taken.id },
      data: { status: 'OCCUPIED', accessCodeEncrypted: 'x' },
    });
    const site = await req('GET', `/public/sites/${slug}`, null);
    expect(site.json()).toEqual({
      name: 'Box Saint-Michel',
      address: '1 rue du Test',
      description: null,
      rentalMode: 'REQUEST',
      publicSlug: slug,
      companyName: `SCI ${run}`,
      documents: [{ type: 'ID_DOCUMENT', isRequired: true }],
      visits: false,
      // Rien de renseigné : ni photo, ni horaires, ni équipements (W19).
      photoUrl: null,
      access: null,
      amenities: [],
    });
    const units = (await req('GET', `/public/sites/${slug}/units`, null)).json().items;
    const refs = units.map((u: { reference: string }) => u.reference);
    expect(refs).toContain(free.reference);
    expect(refs).not.toContain(taken.reference);
    expect(Object.keys(units[0]).sort()).toEqual([
      'areaM2',
      'depositCents',
      'id',
      'monthlyRentCents',
      'planX',
      'planY',
      'reference',
      'type',
    ]);

    await prisma.site.update({ where: { id: siteId }, data: { isPublic: false } });
    expect((await req('GET', `/public/sites/${slug}`, null)).statusCode).toBe(404);
    expect((await apply(free.id)).statusCode).toBe(404);
    await prisma.site.update({ where: { id: siteId }, data: { isPublic: true } });
  });

  it('demande un compte, refuse le prélèvement pendant la bêta et un box d’un autre site', async () => {
    const unit = await newUnit();
    expect(
      (
        await req('POST', `/public/sites/${slug}/applications`, null, {
          unitId: unit.id,
          ...applicant,
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (await apply(unit.id, 'CANDIDATE', { paymentPreference: 'DIRECT_DEBIT' })).statusCode,
    ).toBe(400);
    expect((await apply(unit.id, 'CANDIDATE', { iban: 'FR76…' })).statusCode).toBe(400);
    const other = await prisma.site.create({
      data: {
        companyId,
        name: 'Autre',
        address: 'x',
        publicSlug: `autre-${run}`,
        units: { create: { reference: 'Z1', monthlyRentCents: 1 } },
      },
      include: { units: true },
    });
    expect((await apply(other.units[0]!.id)).statusCode).toBe(404);
    expect(await unitStatus(unit.id)).toBe('FREE');
  });

  it('deux demandes simultanées sur le même box : une seule passe', async () => {
    const unit = await newUnit();
    const [a, b] = await Promise.all([apply(unit.id, 'CANDIDATE'), apply(unit.id, 'CANDIDATE2')]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    expect([a, b].find((r) => r.statusCode === 409)!.json().error.code).toBe('UNIT_NOT_AVAILABLE');
    expect(await prisma.application.count({ where: { unitId: unit.id } })).toBe(1);
  });

  it('la base refuse aussi une deuxième demande en attente sur un box', async () => {
    const unit = await newUnit();
    await apply(unit.id);
    const tenant = await prisma.tenant.findFirstOrThrow({
      where: { companyId, email: { not: emails.CANDIDATE } },
    });
    await expect(
      prisma.application.create({
        data: { unitId: unit.id, tenantId: tenant.id, mode: 'REQUEST' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('reprend la fiche locataire existante de la société et la rattache au compte', async () => {
    const email = `existant-${run}@example.test`;
    const user = await createUser(prisma, email);
    tokens.CANDIDATE2 = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
    const before = await prisma.tenant.create({
      data: { companyId, firstName: 'Ancien', lastName: 'Nom', email, paymentPreference: 'CHECK' },
    });
    expect((await apply((await newUnit()).id, 'CANDIDATE2')).statusCode).toBe(201);
    const after = await prisma.tenant.findUniqueOrThrow({ where: { id: before.id } });
    expect(after).toMatchObject({
      userId: user.id,
      firstName: 'Lucas',
      paymentPreference: 'TRANSFER',
    });
    expect(await prisma.tenant.count({ where: { companyId, email } })).toBe(1);
  });
});

describe('décision du propriétaire', () => {
  it('associé : voit la liste, pas le détail, ne décide pas', async () => {
    const unit = await newUnit();
    const { id } = (await apply(unit.id, 'DECIDED')).json();
    const list = (
      await req('GET', `/companies/${companyId}/applications?status=PENDING`, 'PARTNER')
    ).json().items;
    expect(list.map((a: { id: string }) => a.id)).toContain(id);
    expect(list.every((a: { status: string }) => a.status === 'PENDING')).toBe(true);
    const base = `/companies/${companyId}/applications/${id}`;
    expect((await req('GET', base, 'PARTNER')).statusCode).toBe(403);
    expect((await req('POST', `${base}/accept`, 'PARTNER')).statusCode).toBe(403);
    expect((await req('POST', `${base}/reject`, 'PARTNER')).statusCode).toBe(403);
    expect((await req('GET', base, 'OUTSIDER')).statusCode).toBe(404);
  });

  it('accepte : bail brouillon avec référence de virement unique, box toujours en attente, candidat prévenu', async () => {
    // Une référence LBX-B<n> déjà prise ailleurs : la nouvelle reçoit un numéro.
    const unit = await newUnit();
    const elsewhere = await prisma.site.create({
      data: {
        companyId,
        name: 'Ailleurs',
        address: 'x',
        publicSlug: `ailleurs-${run}`,
        units: { create: { reference: unit.reference, monthlyRentCents: 1 } },
      },
      include: { units: true },
    });
    const tenant = await prisma.tenant.findFirstOrThrow({ where: { companyId } });
    await prisma.lease.create({
      data: {
        unitId: elsewhere.units[0]!.id,
        tenantId: tenant.id,
        startDate: new Date('2026-01-01'),
        monthlyRentCents: 1,
        depositCents: 0,
        paymentReference: `LBX-${unit.reference}`,
        status: 'ENDED',
      },
    });

    const { id } = (await apply(unit.id, 'DECIDED')).json();
    await addValidatedId(prisma, id);
    mailer.sent.length = 0;
    const res = await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'MANAGER');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'ACCEPTED',
      lease: {
        status: 'DRAFT',
        monthlyRentCents: 8500,
        depositCents: 8500,
        paymentReference: `LBX-${unit.reference}-2`,
      },
    });
    expect(await unitStatus(unit.id)).toBe('PENDING');
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: emails.DECIDED,
      subject: `Votre demande pour le box ${unit.reference} est acceptée`,
    });

    // Plus de décision possible ; l'expiration ne la touche pas.
    expect(
      (await req('POST', `/companies/${companyId}/applications/${id}/reject`, 'OWNER')).json().error
        .code,
    ).toBe('APPLICATION_NOT_PENDING');
    await expireApplications(prisma, new Date(Date.now() + 30 * DAY));
    expect((await prisma.application.findUniqueOrThrow({ where: { id } })).status).toBe('ACCEPTED');
  });

  it('refuse d’accepter tant qu’une pièce exigée manque', async () => {
    const { id } = (await apply((await newUnit()).id, 'DECIDED')).json();
    const res = await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'OWNER');
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toEqual({
      code: 'DOCUMENTS_MISSING',
      message:
        "Il manque une pièce exigée : pièce d’identité. Le candidat doit l'envoyer avant que vous acceptiez la demande.",
    });
    await addValidatedId(prisma, id);
    expect(
      (await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'OWNER')).statusCode,
    ).toBe(200);
  });

  it('refuse d’accepter tant qu’une pièce n’est pas validée', async () => {
    const { id } = (await apply((await newUnit()).id, 'DECIDED')).json();
    const doc = await prisma.document.create({
      data: {
        companyId,
        applicationId: id,
        type: 'ID_DOCUMENT',
        fileKey: `id2-${run}`,
        mimeType: 'image/jpeg',
        sizeBytes: 1,
        reviewStatus: 'PENDING',
      },
    });
    const res = await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'OWNER');
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toEqual({
      code: 'DOCUMENTS_NOT_VALIDATED',
      message: "1 pièce du candidat n'est pas validée. Validez-la avant d'accepter la demande.",
    });
    const detail = (await req('GET', `/companies/${companyId}/applications/${id}`, 'OWNER')).json();
    expect(detail.documents).toEqual([
      expect.objectContaining({ id: doc.id, reviewStatus: 'PENDING' }),
    ]);
    await prisma.document.update({ where: { id: doc.id }, data: { reviewStatus: 'VALIDATED' } });
    expect(
      (await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'OWNER')).statusCode,
    ).toBe(200);
  });

  it('refuse une demande expirée que la tâche n’a pas encore traitée', async () => {
    const { id } = (await apply((await newUnit()).id, 'DECIDED')).json();
    await prisma.application.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - DAY) },
    });
    expect(
      (await req('POST', `/companies/${companyId}/applications/${id}/accept`, 'OWNER')).json().error
        .code,
    ).toBe('APPLICATION_NOT_PENDING');
  });

  it('refuse : box libre, refus sobre avec lien vers les box libres', async () => {
    const unit = await newUnit();
    const { id } = (await apply(unit.id, 'DECIDED')).json();
    mailer.sent.length = 0;
    const res = await req('POST', `/companies/${companyId}/applications/${id}/reject`, 'OWNER');
    expect(res.json()).toMatchObject({ status: 'REJECTED', expiresAt: null });
    expect(await unitStatus(unit.id)).toBe('FREE');
    expect(mailer.sent[0]).toMatchObject({
      to: emails.DECIDED,
      subject: `Votre demande pour le box ${unit.reference}`,
    });
    expect(mailer.sent[0]!.text).toContain(`/sites/${slug}`);
    expect(mailer.sent[0]!.text).not.toMatch(/parce que|motif/i);
  });
});

describe('côté candidat', () => {
  it('voit ses demandes, annule une demande en attente puis une demande acceptée', async () => {
    const pending = await newUnit();
    const accepted = await newUnit();
    const a = (await apply(pending.id, 'SELF')).json();
    const b = (await apply(accepted.id, 'SELF')).json();
    await addValidatedId(prisma, b.id);
    await req('POST', `/companies/${companyId}/applications/${b.id}/accept`, 'OWNER');

    const mine = (await req('GET', '/me/applications', 'SELF')).json().items;
    expect(mine.map((x: { id: string }) => x.id)).toEqual(expect.arrayContaining([a.id, b.id]));
    expect((await req('GET', '/me/applications', 'OWNER')).json().items).toEqual([]);
    // On n'annule pas la demande d'un autre.
    expect((await req('POST', `/me/applications/${a.id}/cancel`, 'OWNER')).statusCode).toBe(404);

    expect((await req('POST', `/me/applications/${a.id}/cancel`, 'SELF')).json()).toEqual({
      id: a.id,
      status: 'CANCELLED',
    });
    expect(await unitStatus(pending.id)).toBe('FREE');
    expect((await req('POST', `/me/applications/${b.id}/cancel`, 'SELF')).statusCode).toBe(200);
    expect(await unitStatus(accepted.id)).toBe('FREE');
    expect(await prisma.lease.count({ where: { unitId: accepted.id } })).toBe(0);
    expect((await req('POST', `/me/applications/${b.id}/cancel`, 'SELF')).statusCode).toBe(409);
  });

  it('limite les demandes à 10 par heure et par compte', async () => {
    const user = await createUser(prisma, `presse-${run}@example.test`);
    tokens.CANDIDATE2 = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
    const codes = [];
    for (let i = 0; i < 11; i++) {
      codes.push(
        (await req('POST', `/public/sites/${slug}/applications`, 'CANDIDATE2', {})).statusCode,
      );
    }
    expect(codes).toEqual([...Array(10).fill(400), 429]);
  });
});

describe('fiches locataires', () => {
  it('crée, liste, lit et modifie ; associé en lecture seule ; jamais de RIB', async () => {
    const base = `/companies/${companyId}/tenants`;
    const created = await req('POST', base, 'MANAGER', {
      firstName: 'Sophie',
      lastName: 'Bernard',
      email: `sophie-${run}@example.test`,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      paymentPreference: 'TRANSFER',
      isProfessional: false,
      hasAccount: false,
    });
    expect(created.json()).not.toHaveProperty('ibanEncrypted');
    const dup = await req('POST', base, 'OWNER', {
      firstName: 'x',
      lastName: 'y',
      email: `SOPHIE-${run}@example.test`,
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe('TENANT_EMAIL_TAKEN');

    const list = (await req('GET', base, 'PARTNER')).json().items;
    expect(list.find((t: { id: string }) => t.id === created.json().id)).toMatchObject({
      activeLeases: 0,
    });
    const url = `${base}/${created.json().id}`;
    expect((await req('GET', url, 'PARTNER')).json()).toMatchObject({
      leases: [],
      payments: [],
      applications: [],
    });
    expect((await req('PATCH', url, 'PARTNER', { phone: '0600000000' })).statusCode).toBe(403);
    expect(
      (
        await req('PATCH', url, 'OWNER', { phone: '06 00 00 00 00', paymentPreference: 'CHECK' })
      ).json(),
    ).toMatchObject({ phone: '06 00 00 00 00', paymentPreference: 'CHECK' });
    expect(
      (await req('PATCH', url, 'OWNER', { paymentPreference: 'DIRECT_DEBIT' })).statusCode,
    ).toBe(400);
    expect(
      (
        await req('POST', base, 'PARTNER', {
          firstName: 'x',
          lastName: 'y',
          email: `p-${run}@example.test`,
        })
      ).statusCode,
    ).toBe(403);
    expect((await req('GET', url, 'OUTSIDER')).statusCode).toBe(404);
  });
});
