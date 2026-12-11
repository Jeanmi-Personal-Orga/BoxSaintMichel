import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('emails');
const mailer = createMemoryMailer();
const inbound = `sci-${run}@loumybox.test`;
let root = '';
let app: ReturnType<typeof buildApp>;
const tokens: Record<string, string> = {};
let companyId = '';
let siteId = '';
let unitId = '';
let otherUnitId = '';
let tenantId = '';
let leaseId = '';
const sophie = `sophie-${run}@example.test`;

const req = (method: string, url: string, who: string | null, payload?: object, headers = {}) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}), ...headers },
  });
const base = () => `/companies/${companyId}/emails`;
const receive = (body: object, secret = 'dev-only-inbound-secret') =>
  req('POST', '/webhooks/inbound-email', null, body, { 'x-loumybox-secret': secret });

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-emails-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  await app.ready();
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  await prisma.company.update({ where: { id: companyId }, data: { inboundEmail: inbound } });
  for (const role of ['OWNER', 'MANAGER', 'PARTNER', 'OUTSIDER'] as const) {
    tokens[role] = app.jwt.sign({ sub: users[role].id }, { expiresIn: 600 });
  }
  const site = await prisma.site.create({
    data: { companyId, name: 'Les Box du Moulin', address: 'x', publicSlug: `mail-${run}` },
  });
  siteId = site.id;
  const units = await Promise.all(
    ['A07', 'A08'].map((reference) =>
      prisma.unit.create({
        data: { siteId, reference, monthlyRentCents: 8500, depositCents: 8500 },
      }),
    ),
  );
  unitId = units[0]!.id;
  otherUnitId = units[1]!.id;
  const tenant = await prisma.tenant.create({
    data: { companyId, firstName: 'Sophie', lastName: 'Bernard', email: sophie },
  });
  tenantId = tenant.id;
  leaseId = (
    await prisma.lease.create({
      data: {
        unitId,
        tenantId,
        startDate: parisToday(),
        monthlyRentCents: 8500,
        depositCents: 8500,
        paymentReference: `LBX-A07-${run}`,
        status: 'ACTIVE',
      },
    })
  ).id;
});

afterAll(async () => {
  await app.close();
  await prisma.document.deleteMany({ where: { companyId } });
  await deleteRun(prisma, run);
  await prisma.company.deleteMany({ where: { name: `SCI Neuve ${run}` } });
  await rm(root, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('critère W12 : emails reçus, rangés par box et locataire', () => {
  it('la réception exige le secret et une adresse de société', async () => {
    const email = { from: sophie, to: [inbound], subject: 'x', text: 'y' };
    expect((await receive(email, 'mauvais')).statusCode).toBe(401);
    expect((await receive({ ...email, to: ['inconnue@loumybox.test'] })).statusCode).toBe(404);
  });

  it('range un email de locataire dans son box ; un inconnu reste à ranger', async () => {
    const known = await receive({
      from: `Sophie Bernard <${sophie.toUpperCase()}>`,
      to: [`ABCSCI <${inbound}>`],
      subject: 'Attestation d’assurance 2027',
      text: 'Bonjour,\n\nVoici mon attestation.\n\nSophie',
    });
    expect(known.statusCode).toBe(202);
    expect(known.json()).toMatchObject({ tenantId, unitId });
    // Le service renvoie parfois le même email : rangé une seule fois.
    const twice = {
      from: sophie,
      to: [inbound],
      subject: 'Doublon',
      text: 'x',
      messageId: `<1@${run}>`,
    };
    const first = (await receive(twice)).json();
    expect((await receive(twice)).json()).toEqual(first);
    expect(await prisma.emailMessage.count({ where: { companyId, subject: 'Doublon' } })).toBe(1);
    await prisma.emailMessage.deleteMany({ where: { companyId, subject: 'Doublon' } });
    const unknown = await receive({
      from: 'contact@assurance.test',
      to: [inbound],
      subject: 'Avis d’échéance 2027',
      text: 'Votre avis.',
    });
    expect(unknown.json()).toMatchObject({ tenantId: null, unitId: null });
  });

  it('liste filtrée par box, locataire, sens, non rangés, recherche ; pas pour l’associé', async () => {
    expect((await req('GET', base(), 'PARTNER')).statusCode).toBe(403);
    expect((await req('GET', base(), 'OUTSIDER')).statusCode).toBe(404);
    const all = (await req('GET', base(), 'MANAGER')).json();
    expect(all.items).toHaveLength(2);
    expect(all.items[1]).toMatchObject({
      direction: 'IN',
      fromAddress: sophie,
      subject: 'Attestation d’assurance 2027',
      excerpt: 'Bonjour, Voici mon attestation. Sophie',
      unit: { reference: 'A07', site: { name: 'Les Box du Moulin' } },
      tenant: { firstName: 'Sophie' },
    });
    const count = async (query: string) =>
      (await req('GET', `${base()}?${query}`, 'OWNER')).json().items.length;
    expect(await count(`unitId=${unitId}`)).toBe(1);
    expect(await count(`siteId=${siteId}`)).toBe(1);
    expect(await count(`tenantId=${tenantId}`)).toBe(1);
    expect(await count(`unitId=${otherUnitId}`)).toBe(0);
    expect(await count('unfiled=true')).toBe(1);
    expect(await count('direction=OUT')).toBe(0);
    expect(await count('q=avis')).toBe(1);
  });

  it('se range à la main, dans un box de la société seulement', async () => {
    const id = (await req('GET', `${base()}?unfiled=true`, 'OWNER')).json().items[0].id;
    const foreign = await prisma.unit.findFirst({
      where: { site: { companyId: { not: companyId } } },
    });
    if (foreign) {
      expect(
        (await req('PATCH', `${base()}/${id}`, 'OWNER', { unitId: foreign.id })).statusCode,
      ).toBe(404);
    }
    const res = await req('PATCH', `${base()}/${id}`, 'OWNER', { unitId: otherUnitId });
    expect(res.json()).toMatchObject({
      unit: { reference: 'A08' },
      tenant: null,
      bodyText: 'Votre avis.',
    });
    expect((await req('GET', `${base()}?unfiled=true`, 'OWNER')).json().items).toHaveLength(0);
  });
});

describe('critère W12 : emails envoyés', () => {
  it('écrire à un locataire : au nom de la société, réponse sur son adresse, rangé dans son box', async () => {
    mailer.sent.length = 0;
    const res = await req('POST', base(), 'MANAGER', {
      tenantId,
      subject: 'Accès au portail',
      body: 'Bonjour Sophie,\n\nLe portail sera fermé lundi matin.',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      direction: 'OUT',
      fromAddress: inbound,
      toAddress: sophie,
      unit: { id: unitId },
      tenant: { id: tenantId },
    });
    expect(mailer.sent).toEqual([
      expect.objectContaining({
        to: sophie,
        replyTo: inbound,
        fromName: `SCI ${run} via Loumybox`,
      }),
    ]);
    expect(
      (await req('POST', base(), 'PARTNER', { tenantId, subject: 'x', body: 'y' })).statusCode,
    ).toBe(403);
  });

  it('la quittance envoyée au locataire est rangée aussi', async () => {
    const payment = await prisma.payment.create({
      data: {
        leaseId,
        kind: 'RENT',
        period: parisToday(),
        dueDate: parisToday(),
        amountDueCents: 8500,
      },
    });
    await req('POST', `/companies/${companyId}/payments/${payment.id}/confirm`, 'OWNER', {
      amountCents: 8500,
      paidAt: parisToday().toISOString().slice(0, 10),
      method: 'CHECK',
    });
    const sent = (await req('GET', `${base()}?direction=OUT&unitId=${unitId}`, 'OWNER')).json()
      .items;
    expect(sent.map((e: { subject: string }) => e.subject)).toEqual([
      expect.stringMatching(/^Quittance de loyer – .* – box A07$/),
      'Accès au portail',
    ]);
  });

  it('coffre-fort : documents et emails par site et box', async () => {
    const vault = (await req('GET', `/companies/${companyId}/vault`, 'OWNER')).json();
    expect(vault.inboundEmail).toBe(inbound);
    expect(vault.unfiledEmails).toBe(0);
    expect(vault.sites[0]).toMatchObject({ name: 'Les Box du Moulin', emails: 4 });
    expect(vault.sites[0].units).toEqual([
      expect.objectContaining({
        reference: 'A07',
        tenantName: 'Sophie Bernard',
        documents: 1,
        emails: 3,
      }),
      expect.objectContaining({ reference: 'A08', tenantName: null, documents: 0, emails: 1 }),
    ]);
    const partner = (await req('GET', `/companies/${companyId}/vault`, 'PARTNER')).json();
    expect(partner.sites[0].units[0].emails).toBe(0);
  });

  it('une nouvelle société reçoit son adresse dédiée', async () => {
    const res = await req('POST', '/companies', 'OWNER', { name: `SCI Neuve ${run}` });
    expect(res.json().inboundEmail).toMatch(
      new RegExp(`^sci-neuve-${run.toLowerCase()}@loumybox\\.fr$`),
    );
  });
});
