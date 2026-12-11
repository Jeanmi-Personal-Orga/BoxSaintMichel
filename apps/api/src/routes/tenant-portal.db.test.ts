import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { encrypt } from '../crypto.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('portal');
const mailer = createMemoryMailer();
let root = '';
let app: ReturnType<typeof buildApp>;

const tokens: Record<string, string> = {};
let companyId = '';
let otherCompanyId = '';
let tenantId = '';
let leaseId = '';
let otherLeaseId = '';
let foreignLeaseId = '';
let paymentId = '';
const claire = `claire-${run}@example.test`;

const req = (method: string, url: string, who: string | null, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: who ? { authorization: `Bearer ${tokens[who]}` } : {},
  });
const linkOf = () => {
  const text = mailer.sent.findLast((m) => m.to === claire)!.text;
  return text.match(/invitation-locataire\/([A-Za-z0-9_-]+)/)![1]!;
};

async function newLease(cid: string, tid: string, ref: string, status: 'ACTIVE' | 'DRAFT') {
  const site = await prisma.site.create({
    data: {
      companyId: cid,
      name: `Site ${ref}`,
      address: '3 avenue Saint-Michel',
      publicSlug: `p-${ref}-${run}`,
    },
  });
  return prisma.lease.create({
    data: {
      unit: {
        create: {
          siteId: site.id,
          reference: ref,
          monthlyRentCents: 7000,
          depositCents: 7000,
          status: 'OCCUPIED',
          accessCodeEncrypted: encrypt('4719'),
        },
      },
      tenant: { connect: { id: tid } },
      startDate: parisToday(),
      monthlyRentCents: 7000,
      depositCents: 7000,
      paymentDay: 5,
      paymentReference: `LBX-${ref}-${run}`,
      status,
    },
  });
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-portal-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  await app.ready();
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const sign = (id: string) => app.jwt.sign({ sub: id }, { expiresIn: 600 });
  for (const role of ['OWNER', 'PARTNER', 'TENANT', 'OUTSIDER'] as const)
    tokens[role] = sign(users[role].id);
  const tenant = await prisma.tenant.create({
    data: {
      companyId,
      firstName: 'Claire',
      lastName: 'Dubois',
      email: claire,
      paymentPreference: 'TRANSFER',
    },
  });
  tenantId = tenant.id;
  leaseId = (await newLease(companyId, tenantId, 'A11', 'ACTIVE')).id;
  // Même locataire chez une autre société (un autre compte du propriétaire extérieur).
  otherCompanyId = (await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } })).id;
  const otherTenant = await prisma.tenant.create({
    data: { companyId: otherCompanyId, firstName: 'Claire', lastName: 'Dubois', email: claire },
  });
  otherLeaseId = (await newLease(otherCompanyId, otherTenant.id, 'C02', 'DRAFT')).id;
  // Bail d'un autre locataire, dans la même société : jamais visible.
  const someone = await prisma.tenant.findFirstOrThrow({
    where: { companyId, userId: users.TENANT.id },
  });
  foreignLeaseId = (await newLease(companyId, someone.id, 'Z99', 'ACTIVE')).id;
  paymentId = (
    await prisma.payment.create({
      data: {
        leaseId,
        kind: 'RENT',
        period: parisToday(),
        dueDate: parisToday(),
        amountDueCents: 7000,
      },
    })
  ).id;
  await prisma.document.create({
    data: {
      companyId,
      leaseId,
      type: 'LEASE',
      fileKey: `portal/${run}/bail.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 4,
    },
  });
  await prisma.document.create({
    data: {
      companyId,
      leaseId: foreignLeaseId,
      type: 'LEASE',
      fileKey: `portal/${run}/autre.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 4,
    },
  });
  await prisma.document.create({
    data: {
      companyId,
      leaseId,
      type: 'PHOTO',
      fileKey: `portal/${run}/photo.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes: 4,
    },
  });
});

afterAll(async () => {
  await app.close();
  await prisma.document.deleteMany({ where: { fileKey: { startsWith: `portal/${run}` } } });
  await prisma.emailMessage.deleteMany({ where: { companyId } });
  await prisma.payment.deleteMany({
    where: { leaseId: { in: [leaseId, otherLeaseId, foreignLeaseId] } },
  });
  await prisma.lease.deleteMany({ where: { id: { in: [leaseId, otherLeaseId, foreignLeaseId] } } });
  await deleteRun(prisma, run);
  await prisma.user.deleteMany({ where: { email: claire } });
  await rm(root, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('critère W11 : invitation et connexion du locataire', () => {
  it('le propriétaire invite ; la page d’invitation se lit sans compte', async () => {
    expect(
      (await req('POST', `/companies/${companyId}/tenants/${tenantId}/invite`, 'PARTNER'))
        .statusCode,
    ).toBe(403);
    const res = await req('POST', `/companies/${companyId}/tenants/${tenantId}/invite`, 'OWNER');
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ portal: 'INVITED', email: claire });
    const sent = mailer.sent.findLast((m) => m.to === claire)!;
    expect(sent.subject).toBe(`SCI ${run} vous invite sur Loumybox`);
    expect(sent.text).toContain('pour le box A11');
    const view = await req('GET', `/tenant-invitations/${linkOf()}`, null);
    expect(view.json()).toEqual({
      email: claire,
      firstName: 'Claire',
      companyName: `SCI ${run}`,
      units: ['A11'],
      accountExists: false,
    });
    const detail = (
      await req('GET', `/companies/${companyId}/tenants/${tenantId}`, 'OWNER')
    ).json();
    expect(detail.portal).toBe('INVITED');
  });

  it('seul un compte à l’adresse invitée accepte ; une seule fois', async () => {
    const token = linkOf();
    expect(
      (await req('POST', `/tenant-invitations/${token}/accept`, 'OUTSIDER')).json().error.code,
    ).toBe('INVITATION_EMAIL_MISMATCH');
    const user = await createUser(prisma, claire);
    tokens.CLAIRE = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
    expect((await req('GET', '/tenant/leases', 'CLAIRE')).json().items).toEqual([]);
    const ok = await req('POST', `/tenant-invitations/${token}/accept`, 'CLAIRE');
    expect(ok.json()).toEqual({ companyName: `SCI ${run}` });
    expect(
      (await req('POST', `/tenant-invitations/${token}/accept`, 'CLAIRE')).json().error.code,
    ).toBe('INVITATION_INVALID');
    expect(
      (await req('POST', `/companies/${companyId}/tenants/${tenantId}/invite`, 'OWNER')).json()
        .error.code,
    ).toBe('TENANT_ALREADY_LINKED');
    expect(
      (await req('GET', `/companies/${companyId}/tenants/${tenantId}`, 'OWNER')).json().portal,
    ).toBe('LINKED');
    // L'autre société ne l'a pas invitée : son bail n'apparaît qu'une fois rattaché lui aussi.
    await prisma.tenant.updateMany({
      where: { companyId: otherCompanyId, email: claire },
      data: { userId: user.id },
    });
  });
});

describe('critère W11 : mon box, paiements, quittances, documents, contact', () => {
  it('ne voit que ses propres baux, toutes sociétés confondues ; code après le premier paiement', async () => {
    const items = (await req('GET', '/tenant/leases', 'CLAIRE')).json().items;
    expect(items.map((l: { id: string }) => l.id)).toEqual([leaseId, otherLeaseId]);
    expect(items[0]).toMatchObject({
      status: 'ACTIVE',
      accessCode: null,
      firstPaymentReceived: false,
      paymentPreference: 'TRANSFER',
      unit: { reference: 'A11', site: { address: '3 avenue Saint-Michel' } },
      company: { name: `SCI ${run}`, contact: { email: `owner-${run}@example.test` } },
      nextPayment: { id: paymentId, amountDueCents: 7000, hasReceipt: false },
    });
    expect((await req('GET', `/tenant/leases/${foreignLeaseId}`, 'CLAIRE')).statusCode).toBe(404);
    expect((await req('GET', `/tenant/payments/${paymentId}/receipt`, 'CLAIRE')).statusCode).toBe(
      404,
    );

    await req('POST', `/companies/${companyId}/payments/${paymentId}/confirm`, 'OWNER', {
      amountCents: 7000,
      paidAt: parisToday().toISOString().slice(0, 10),
      method: 'TRANSFER',
    });
    const lease = (await req('GET', `/tenant/leases/${leaseId}`, 'CLAIRE')).json();
    expect(lease).toMatchObject({
      accessCode: '4719',
      firstPaymentReceived: true,
      nextPayment: null,
    });
  });

  it('paiements et quittance ; jamais ceux d’un autre', async () => {
    const payments = (await req('GET', '/tenant/payments', 'CLAIRE')).json().items;
    expect(payments).toEqual([
      expect.objectContaining({
        id: paymentId,
        status: 'PAID',
        hasReceipt: true,
        unitReference: 'A11',
      }),
    ]);
    const receipt = await req('GET', `/tenant/payments/${paymentId}/receipt`, 'CLAIRE');
    expect(receipt.statusCode).toBe(200);
    expect(receipt.headers['content-type']).toBe('application/pdf');
    expect(receipt.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await req('GET', `/tenant/payments/${paymentId}/receipt`, 'TENANT')).statusCode).toBe(
      404,
    );
  });

  it('documents : bail et quittance, sans les photos ni les documents des autres', async () => {
    const docs = (await req('GET', '/tenant/documents', 'CLAIRE')).json().items;
    expect(docs.map((d: { type: string }) => d.type).sort()).toEqual(['LEASE', 'RECEIPT']);
    const receipt = docs.find((d: { type: string }) => d.type === 'RECEIPT');
    expect((await req('GET', `/tenant/documents/${receipt.id}/file`, 'CLAIRE')).statusCode).toBe(
      200,
    );
    const foreign = await prisma.document.findFirstOrThrow({ where: { leaseId: foreignLeaseId } });
    expect((await req('GET', `/tenant/documents/${foreign.id}/file`, 'CLAIRE')).statusCode).toBe(
      404,
    );
  });

  it('coordonnées et préférence de paiement ; message au propriétaire rangé dans les emails', async () => {
    const res = await req('PATCH', '/tenant/profile', 'CLAIRE', {
      phone: '06 52 19 74 30',
      paymentPreference: 'CHECK',
    });
    expect(res.json()).toEqual({ phone: '06 52 19 74 30', paymentPreference: 'CHECK' });
    expect(
      (await req('PATCH', '/tenant/profile', 'OUTSIDER', { phone: null })).json().error.code,
    ).toBe('TENANT_NOT_LINKED');

    const bad = await req('POST', '/tenant/messages', 'CLAIRE', { leaseId, subject: '', body: '' });
    expect(bad.statusCode).toBe(400);
    expect(
      (
        await req('POST', '/tenant/messages', 'CLAIRE', {
          leaseId: foreignLeaseId,
          subject: 'x',
          body: 'y',
        })
      ).statusCode,
    ).toBe(404);
    mailer.sent.length = 0;
    const sent = await req('POST', '/tenant/messages', 'CLAIRE', {
      leaseId,
      subject: 'Badge du portail',
      body: 'Bonjour,\n\nLe badge ne fonctionne plus depuis ce matin.',
    });
    expect(sent.statusCode).toBe(201);
    const stored = await prisma.emailMessage.findUniqueOrThrow({ where: { id: sent.json().id } });
    expect(stored).toMatchObject({
      direction: 'IN',
      fromAddress: claire,
      tenantId,
      subject: 'Badge du portail',
    });
    expect(mailer.sent.map((m) => m.to).sort()).toEqual([
      `manager-${run}@example.test`,
      `owner-${run}@example.test`,
    ]);
    expect(mailer.sent[0]).toMatchObject({
      subject: 'Message de Claire Dubois (box A11) : Badge du portail',
      replyTo: claire,
    });
  });
});
