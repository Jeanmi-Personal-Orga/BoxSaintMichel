import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TenantDocument, TenantLease } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

// W17 : le locataire dépose son attestation d'assurance ; le propriétaire la valide ou la refuse.

const prisma = new PrismaClient();
const run = runId('w17');
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
const mailer = createMemoryMailer();
let root = '';
let app: ReturnType<typeof buildApp>;

type Who = 'OWNER' | 'PARTNER' | 'TENANT' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let leaseId = '';
let unitId = '';
let ownerEmail = '';

const auth = (who: Who) => ({ authorization: `Bearer ${tokens[who]}` });
const req = (method: string, url: string, who: Who, payload?: object) =>
  app.inject({ method: method as 'GET', url, payload, headers: auth(who) });
const upload = (query: Record<string, string>, who: Who = 'TENANT', body: Buffer = PDF) =>
  app.inject({
    method: 'POST',
    url: `/tenant/documents?${new URLSearchParams(query)}`,
    payload: body,
    headers: { ...auth(who), 'content-type': 'application/pdf' },
  });
/** Fichiers rangés sur le disque (le stockage les répartit dans des sous-dossiers). */
const storedFiles = async () => {
  const entries = await readdir(root, { recursive: true });
  const files = await Promise.all(entries.map(async (e) => (await stat(join(root, e))).isFile()));
  return files.filter(Boolean).length;
};
const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const myLease = async () =>
  (await req('GET', `/tenant/leases/${leaseId}`, 'TENANT')).json<TenantLease>();
const myDocuments = async () =>
  (await req('GET', '/tenant/documents', 'TENANT')).json<{ items: TenantDocument[] }>().items;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-w17-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  ownerEmail = users.OWNER.email;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Les Box du Moulin',
      address: '12 rue du Moulin',
      publicSlug: `w17-${run}`,
      documentRequirements: { create: { type: 'INSURANCE_CERTIFICATE', isRequired: false } },
    },
  });
  const tenant = await prisma.tenant.findFirstOrThrow({
    where: { companyId, userId: users.TENANT.id },
  });
  const lease = await prisma.lease.create({
    data: {
      unit: { create: { siteId: site.id, reference: 'A07', monthlyRentCents: 8500 } },
      tenant: { connect: { id: tenant.id } },
      startDate: new Date('2026-03-01T00:00:00.000Z'),
      monthlyRentCents: 8500,
      depositCents: 8500,
      paymentReference: `LBX-A07-${run}`,
      status: 'ACTIVE',
    },
    select: { id: true, unitId: true },
  });
  leaseId = lease.id;
  unitId = lease.unitId;
  await app.ready();
  for (const who of ['OWNER', 'PARTNER', 'TENANT', 'OUTSIDER'] as const) {
    tokens[who] = app.jwt.sign({ sub: users[who].id }, { expiresIn: 600 });
  }
});

beforeEach(() => {
  mailer.sent.length = 0;
});

afterAll(async () => {
  await app.close();
  await prisma.auditLog.deleteMany({ where: { companyId } });
  await prisma.document.deleteMany({ where: { companyId } });
  await deleteRun(prisma, run);
  await prisma.$disconnect();
  await rm(root, { recursive: true, force: true });
});

describe('W17 : attestation d’assurance déposée par le locataire', () => {
  it('refuse sans date, attestation expirée, mauvais format, bail d’un autre', async () => {
    expect((await myLease()).insuranceNeeded).toBe(true);
    const noDate = await upload({ leaseId, type: 'INSURANCE_CERTIFICATE' });
    expect(noDate.statusCode).toBe(400);
    expect(noDate.json().error.details[0].path).toBe('validUntil');
    const expired = await upload({
      leaseId,
      type: 'INSURANCE_CERTIFICATE',
      validUntil: '2020-01-01',
    });
    expect(expired.json().error.code).toBe('DOCUMENT_EXPIRED');
    const notPdf = await upload(
      { leaseId, type: 'INSURANCE_CERTIFICATE', validUntil: future(200) },
      'TENANT',
      Buffer.from('%PDX bonjour'),
    );
    expect(notPdf.statusCode).toBe(415);
    const other = await upload(
      { leaseId, type: 'INSURANCE_CERTIFICATE', validUntil: future(200) },
      'OUTSIDER',
    );
    expect(other.statusCode).toBe(404);
    expect(await storedFiles()).toBe(0);
  });

  it('dépose l’attestation : en attente, propriétaire prévenu, bandeau retiré', async () => {
    const res = await upload({ leaseId, type: 'INSURANCE_CERTIFICATE', validUntil: future(200) });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ reviewStatus: 'PENDING', unitReference: 'A07' });

    expect(mailer.sent.map((m) => m.to)).toContain(ownerEmail);
    const email = mailer.sent.find((m) => m.to === ownerEmail)!;
    expect(email.subject).toBe('Attestation d’assurance de Test Locataire (box A07)');

    expect((await myLease()).insuranceNeeded).toBe(false);
    const [doc] = await myDocuments();
    expect(doc).toMatchObject({
      type: 'INSURANCE_CERTIFICATE',
      sentByMe: true,
      reviewStatus: 'PENDING',
      validUntil: future(200),
      unitReference: 'A07',
    });

    // Côté propriétaire, sur la fiche du box.
    const docs = await req('GET', `/companies/${companyId}/documents?unitId=${unitId}`, 'OWNER');
    expect(docs.json().items[0]).toMatchObject({ id: doc!.id, reviewStatus: 'PENDING' });
  });

  it('une nouvelle attestation remplace celle pas encore validée ; un « autre » s’ajoute', async () => {
    await upload({ leaseId, type: 'INSURANCE_CERTIFICATE', validUntil: future(300) });
    await upload({ leaseId, type: 'OTHER' });
    await upload({ leaseId, type: 'OTHER' });
    const docs = await myDocuments();
    expect(docs.filter((d) => d.type === 'INSURANCE_CERTIFICATE')).toHaveLength(1);
    expect(docs.filter((d) => d.type === 'OTHER')).toHaveLength(2);
    expect(await storedFiles()).toBe(3);
  });

  it('le propriétaire refuse avec un mot : le locataire est prévenu, le bandeau revient', async () => {
    const [insurance] = (await myDocuments()).filter((d) => d.type === 'INSURANCE_CERTIFICATE');
    const partner = await req(
      'POST',
      `/companies/${companyId}/documents/${insurance!.id}/reject`,
      'PARTNER',
      {},
    );
    expect(partner.statusCode).toBe(403);
    const res = await req(
      'POST',
      `/companies/${companyId}/documents/${insurance!.id}/reject`,
      'OWNER',
      { message: 'Le nom de l’assuré ne correspond pas.' },
    );
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().reviewStatus).toBe('REJECTED');
    const email = mailer.sent.at(-1)!;
    expect(email.subject).toBe('Document à renvoyer – box A07');
    expect(email.text).toContain('« Le nom de l’assuré ne correspond pas. »');
    expect((await myLease()).insuranceNeeded).toBe(true);
  });

  it('une attestation validée couvre le box jusqu’à sa date de fin', async () => {
    const res = await upload({ leaseId, type: 'INSURANCE_CERTIFICATE', validUntil: future(30) });
    const { id } = res.json();
    const ok = await req('POST', `/companies/${companyId}/documents/${id}/validate`, 'OWNER');
    expect(ok.json().reviewStatus).toBe('VALIDATED');
    expect((await myLease()).insuranceNeeded).toBe(false);
    // Expirée : le bandeau revient.
    await prisma.document.update({
      where: { id },
      data: { validUntil: new Date('2020-01-01T00:00:00.000Z') },
    });
    expect((await myLease()).insuranceNeeded).toBe(true);
  });

  it('une pièce de demande de location ne se refuse pas par cette route', async () => {
    const application = await prisma.application.create({
      data: {
        unitId,
        tenantId: (await prisma.lease.findUniqueOrThrow({ where: { id: leaseId } })).tenantId,
        mode: 'REQUEST',
      },
    });
    const doc = await prisma.document.create({
      data: {
        companyId,
        applicationId: application.id,
        type: 'ID_DOCUMENT',
        fileKey: `w17-${run}-id`,
        mimeType: 'application/pdf',
        sizeBytes: 10,
        reviewStatus: 'PENDING',
      },
    });
    const res = await req(
      'POST',
      `/companies/${companyId}/documents/${doc.id}/reject`,
      'OWNER',
      {},
    );
    expect(res.statusCode).toBe(404);
  });
});
