import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { encrypt } from '../crypto.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer, type Mailer, type MailMessage } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { sendAccessCodeIfDue } from '../leases/access-code.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

// W14 : bail en PDF (propriétaire, locataire) et email du code d'accès.

const prisma = new PrismaClient();
const run = runId('w14');
let root = '';
let app: ReturnType<typeof buildApp>;
const mailer = createMemoryMailer();

type Who = 'OWNER' | 'PARTNER' | 'TENANT' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let tenantId = '';
let tenantEmail = '';
let counter = 0;

const req = (method: string, url: string, who: Who, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { authorization: `Bearer ${tokens[who]}` },
  });
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Box et bail du locataire de test ; code d'accès facultatif. */
async function newLease(
  data: { status?: 'DRAFT' | 'ACTIVE'; code?: string; signedAt?: Date | null } = {},
) {
  const reference = `C${++counter}`;
  const lease = await prisma.lease.create({
    data: {
      unit: {
        create: {
          siteId,
          reference,
          areaM2: 5,
          monthlyRentCents: 6500,
          depositCents: 6500,
          ...(data.code ? { accessCodeEncrypted: encrypt(data.code) } : {}),
        },
      },
      tenant: { connect: { id: tenantId } },
      startDate: new Date('2027-01-04T00:00:00.000Z'),
      monthlyRentCents: 6500,
      depositCents: 6500,
      paymentDay: 5,
      paymentReference: `LBX-${reference}-${run}`,
      status: data.status ?? 'ACTIVE',
      signedAt: data.signedAt === undefined ? null : data.signedAt,
      signatureMode: data.signedAt ? 'SIMULATED' : 'PAPER',
    },
    select: { id: true, unitId: true },
  });
  const payment = await prisma.payment.create({
    data: {
      leaseId: lease.id,
      kind: 'RENT',
      period: new Date('2027-01-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-04T00:00:00.000Z'),
      amountDueCents: 6500,
    },
    select: { id: true },
  });
  return { ...lease, reference, paymentId: payment.id };
}

const confirm = (paymentId: string, amountCents = 6500) =>
  req('POST', `/companies/${companyId}/payments/${paymentId}/confirm`, 'OWNER', {
    amountCents,
    paidAt: iso(parisToday()),
    method: 'CHECK',
  });
const codeEmails = () => mailer.sent.filter((m) => m.subject.includes("code d'accès"));

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-w14-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Box Saint-Michel',
      address: '12 rue du Port, 50170 Le Mont-Saint-Michel',
      publicSlug: `w14-${run}`,
    },
  });
  siteId = site.id;
  const tenant = await prisma.tenant.findFirstOrThrow({
    where: { companyId, userId: users.TENANT.id },
  });
  tenantId = tenant.id;
  tenantEmail = tenant.email;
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

describe('bail en PDF', () => {
  it('le propriétaire et un associé le téléchargent ; une autre société ne le voit pas', async () => {
    const lease = await newLease();
    for (const who of ['OWNER', 'PARTNER'] as const) {
      const res = await req('GET', `/companies/${companyId}/leases/${lease.id}/pdf`, who);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toBe(
        `attachment; filename="bail-${lease.reference.toLowerCase()}-box-saint-michel.pdf"`,
      );
      expect(res.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    }
    const outsider = await req('GET', `/companies/${companyId}/leases/${lease.id}/pdf`, 'OUTSIDER');
    expect(outsider.statusCode).toBe(404);
  });

  it('le locataire télécharge son bail, même brouillon à signer ; pas celui d’un autre', async () => {
    const draft = await newLease({ status: 'DRAFT' });
    const mine = await req('GET', `/tenant/leases/${draft.id}/pdf`, 'TENANT');
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    const other = await req('GET', `/tenant/leases/${draft.id}/pdf`, 'OUTSIDER');
    expect(other.statusCode).toBe(404);
  });
});

describe("email du code d'accès", () => {
  it('part au premier paiement reçu, une seule fois, et se range sans le code', async () => {
    const lease = await newLease({ code: '2580#' });
    expect((await confirm(lease.paymentId, 3000)).statusCode).toBe(200);
    expect(codeEmails()).toHaveLength(1);
    const [email] = codeEmails() as [MailMessage];
    expect(email.to).toBe(tenantEmail);
    expect(email.subject).toBe(`Votre code d'accès – box ${lease.reference}`);
    expect(email.text).toContain("Code d'accès : 2580#");

    // Deuxième versement : rien de plus.
    expect((await confirm(lease.paymentId, 3500)).statusCode).toBe(200);
    expect(codeEmails()).toHaveLength(1);

    const filed = await prisma.emailMessage.findMany({
      where: { companyId, unitId: lease.unitId, subject: { contains: "code d'accès" } },
    });
    expect(filed).toHaveLength(1);
    expect(filed[0]!.bodyText).toContain("Code d'accès : ••••");
    expect(filed[0]!.bodyText).not.toContain('2580');
  });

  it('ne part pas sans code, ni pour un bail brouillon', async () => {
    const noCode = await newLease();
    await confirm(noCode.paymentId);
    expect(codeEmails()).toHaveLength(0);
    expect(
      (await prisma.lease.findUniqueOrThrow({ where: { id: noCode.id } })).accessCodeSentAt,
    ).toBeNull();

    const draft = await newLease({ status: 'DRAFT', code: '1111' });
    await prisma.payment.update({
      where: { id: draft.paymentId },
      data: { amountPaidCents: 6500 },
    });
    expect(await sendAccessCodeIfDue(prisma, mailer, draft.id)).toBe(false);
  });

  it('code saisi après le premier paiement : le premier email part ; changé ensuite : « Nouveau code »', async () => {
    const lease = await newLease();
    await confirm(lease.paymentId);
    const patch = (accessCode: string | null) =>
      req('PATCH', `/companies/${companyId}/units/${lease.unitId}`, 'OWNER', { accessCode });

    expect((await patch('4321')).statusCode).toBe(200);
    expect(codeEmails().map((m) => m.subject)).toEqual([
      `Votre code d'accès – box ${lease.reference}`,
    ]);

    // Même code : rien. Code retiré : rien.
    await patch('4321');
    await patch(null);
    expect(codeEmails()).toHaveLength(1);

    await patch('9876');
    expect(codeEmails()).toHaveLength(2);
    const changed = codeEmails()[1]!;
    expect(changed.subject).toBe(`Nouveau code d'accès – box ${lease.reference}`);
    expect(changed.text).toContain("Code d'accès : 9876");
    expect(changed.text).toContain("L'ancien code ne fonctionne plus.");
  });

  it('un échec d’envoi laisse le prochain essai repartir ; deux appels simultanés n’envoient qu’un email', async () => {
    const lease = await newLease({ code: '5555' });
    await prisma.payment.update({
      where: { id: lease.paymentId },
      data: { amountPaidCents: 6500, status: 'PAID' },
    });
    const failing: Mailer = {
      async send() {
        throw new Error('SMTP indisponible');
      },
    };
    await expect(sendAccessCodeIfDue(prisma, failing, lease.id)).rejects.toThrow('SMTP');
    expect(
      (await prisma.lease.findUniqueOrThrow({ where: { id: lease.id } })).accessCodeSentAt,
    ).toBeNull();

    const results = await Promise.all([
      sendAccessCodeIfDue(prisma, mailer, lease.id),
      sendAccessCodeIfDue(prisma, mailer, lease.id),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(codeEmails()).toHaveLength(1);
  });

  it('le paiement est enregistré même si l’email ne part pas', async () => {
    const failingApp = buildApp({
      prisma,
      storage: createDiskStorage(root),
      mailer: {
        async send() {
          throw new Error('SMTP indisponible');
        },
      },
    });
    await failingApp.ready();
    const lease = await newLease({ code: '7777' });
    const res = await failingApp.inject({
      method: 'POST',
      url: `/companies/${companyId}/payments/${lease.paymentId}/confirm`,
      payload: { amountCents: 6500, paidAt: iso(parisToday()), method: 'CHECK' },
      headers: { authorization: `Bearer ${tokens.OWNER}` },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().status).toBe('PAID');
    await failingApp.close();
  });
});
