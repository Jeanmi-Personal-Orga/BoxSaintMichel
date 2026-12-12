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

describe('critère W18 : pièces jointes des emails reçus', () => {
  const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const b64 = (b: Buffer) => b.toString('base64');
  type Detail = {
    attachmentCount: number;
    attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number }[];
    droppedAttachments: string[];
  };
  const docs = async (query: string, who = 'OWNER') =>
    (await req('GET', `/companies/${companyId}/documents${query}`, who)).json<{
      items: {
        id: string;
        emailMessageId: string | null;
        fileName: string | null;
        siteId: string | null;
      }[];
    }>().items;

  it('garde les PDF et les photos, chiffrés, rangés avec l’email ; note les autres', async () => {
    const res = await receive({
      messageId: `<pj-${run}@mail>`,
      from: `Sophie Bernard <${sophie}>`,
      to: [inbound],
      subject: 'Attestation d’assurance 2027',
      text: 'Bonjour, voici mon attestation.',
      attachments: [
        { filename: 'attestation-2027.pdf', contentType: 'application/pdf', content: b64(PDF) },
        { filename: '../../photo du box.png', content: b64(PNG) },
        { filename: 'contrat.docx', content: b64(Buffer.from('PK\u0003\u0004 docx')) },
        // Un « PDF » qui n'en est pas un : refusé d'après son contenu.
        { filename: 'faux.pdf', contentType: 'application/pdf', content: b64(Buffer.from('MZ')) },
      ],
    });
    expect(res.statusCode, res.body).toBe(202);
    const email = res.json<{ id: string; unitId: string; attachmentCount: number }>();
    expect(email).toMatchObject({ unitId, attachmentCount: 2 });

    const detail = (await req('GET', `${base()}/${email.id}`, 'OWNER')).json<Detail>();
    expect(detail.attachments.map((a) => [a.fileName, a.mimeType])).toEqual([
      ['attestation-2027.pdf', 'application/pdf'],
      ['photo du box.png', 'image/png'],
    ]);
    expect(detail.droppedAttachments).toEqual(['contrat.docx', 'faux.pdf']);
    const list = (await req('GET', `${base()}?unitId=${unitId}`, 'OWNER')).json();
    expect(list.items.find((e: { id: string }) => e.id === email.id).attachmentCount).toBe(2);

    // Parmi les documents du box et du locataire, avec leur nom.
    const unitDocs = (await docs(`?unitId=${unitId}`)).filter((d) => d.emailMessageId);
    expect(unitDocs.map((d) => d.fileName).sort()).toEqual([
      'attestation-2027.pdf',
      'photo du box.png',
    ]);
    expect(unitDocs.every((d) => d.siteId === siteId)).toBe(true);
    expect((await docs(`?tenantId=${tenantId}`)).filter((d) => d.emailMessageId)).toHaveLength(2);

    // Chiffré sur le disque, rendu tel quel au téléchargement.
    const pdf = detail.attachments[0]!;
    const stored = await prisma.document.findUniqueOrThrow({ where: { id: pdf.id } });
    expect(stored.isEncrypted).toBe(true);
    const file = await req('GET', `/companies/${companyId}/documents/${pdf.id}/file`, 'OWNER');
    expect(file.statusCode).toBe(200);
    expect(file.rawPayload.equals(PDF)).toBe(true);

    // L'associé ne voit pas les pièces jointes : les emails sont réservés à ceux qui gèrent.
    const partner = await req('GET', `/companies/${companyId}/documents/${pdf.id}/file`, 'PARTNER');
    expect(partner.statusCode).toBe(404);
    expect((await docs(`?unitId=${unitId}`, 'PARTNER')).some((d) => d.emailMessageId)).toBe(false);

    // Une seconde livraison du même message ne garde rien deux fois.
    const again = await receive({
      messageId: `<pj-${run}@mail>`,
      from: sophie,
      to: [inbound],
      attachments: [{ filename: 'attestation-2027.pdf', content: b64(PDF) }],
    });
    expect(again.json()).toMatchObject({ id: email.id, attachmentCount: 2 });
    expect(await prisma.document.count({ where: { emailMessageId: email.id } })).toBe(2);
  });

  it('un email à ranger garde ses pièces jointes sur lui ; les ranger les range avec lui', async () => {
    const res = await receive({
      from: 'syndic@exemple.fr',
      to: [inbound],
      subject: 'Facture d’entretien',
      attachments: [{ filename: 'facture.pdf', content: b64(PDF) }],
    });
    const { id } = res.json<{ id: string }>();
    const [attachment] = (await req('GET', `${base()}/${id}`, 'OWNER')).json<Detail>().attachments;
    expect(attachment).toBeTruthy();

    // Pas encore parmi les documents de la société ni dans le coffre-fort.
    expect((await docs('')).some((d) => d.id === attachment!.id)).toBe(false);
    const vault = await req('GET', `/companies/${companyId}/vault`, 'OWNER');
    const before = vault.json().company.documents;
    // Mais téléchargeable depuis l'email.
    const file = await req(
      'GET',
      `/companies/${companyId}/documents/${attachment!.id}/file`,
      'OWNER',
    );
    expect(file.statusCode).toBe(200);

    // Rangé dans le box A08 : la pièce jointe le suit, avec son site.
    const filed = await req('PATCH', `${base()}/${id}`, 'MANAGER', { unitId: otherUnitId });
    expect(filed.statusCode, filed.body).toBe(200);
    expect(filed.json().attachments).toHaveLength(1);
    const [doc] = (await docs(`?unitId=${otherUnitId}`)).filter((d) => d.id === attachment!.id);
    expect(doc).toMatchObject({ siteId, fileName: 'facture.pdf' });

    // Retiré du box : il redevient « à ranger », la pièce jointe quitte les documents du box.
    await req('PATCH', `${base()}/${id}`, 'MANAGER', { unitId: null });
    expect((await docs(`?unitId=${otherUnitId}`)).some((d) => d.id === attachment!.id)).toBe(false);
    const after = (await req('GET', `/companies/${companyId}/vault`, 'OWNER')).json();
    expect(after.company.documents).toBe(before);
  });

  it('refuse une pièce jointe illisible ; rien n’est écrit', async () => {
    const before = await prisma.document.count({ where: { companyId } });
    const res = await receive({
      from: sophie,
      to: [inbound],
      attachments: [{ filename: 'x.pdf', content: 'pas du base64 !' }],
    });
    expect(res.statusCode).toBe(400);
    expect(await prisma.document.count({ where: { companyId } })).toBe(before);
  });
});
