import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PaymentDetail, PaymentList } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { companyCode, issueReceipt, monthLabel } from '../payments/receipt.ts';
import { sendDueReminders } from '../payments/reminders.ts';
import { addMonths } from '../leases/lifecycle.ts';
import { addPayment, markLatePayments } from '../payments/status.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('payments');
const DAY = 24 * 60 * 60 * 1000;
let root = '';
let app: ReturnType<typeof buildApp>;
const mailer = createMemoryMailer();

type Who = 'OWNER' | 'MANAGER' | 'PARTNER' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let site2Id = '';
let tenantId = '';
let tenant2Id = '';
let leaseId = '';
let lease2Id = '';

const req = (method: string, url: string, who: Who, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { authorization: `Bearer ${tokens[who]}` },
  });
const base = () => `/companies/${companyId}/payments`;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const today = () => parisToday();
/** Mois (AAAA-MM) éloigné, propre à ce fichier : aucun autre test n'y crée d'échéance. */
const MONTH = '2031-03';
const day = (n: number) => new Date(`${MONTH}-${String(n).padStart(2, '0')}T00:00:00.000Z`);

/** Échéance dépassée : dix jours avant aujourd'hui. */
const pastDue = () => new Date(today().getTime() - 10 * DAY);

let counter = 0;
const newPayment = (data: {
  leaseId?: string;
  dueDate?: Date;
  amountDueCents?: number;
  status?: 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';
  amountPaidCents?: number;
}) =>
  prisma.payment.create({
    data: {
      leaseId: data.leaseId ?? leaseId,
      kind: 'RENT',
      period: addMonths(day(1), 12 + ++counter), // période unique par échéance de test
      dueDate: data.dueDate ?? day(5),
      amountDueCents: data.amountDueCents ?? 8500,
      amountPaidCents: data.amountPaidCents ?? 0,
      status: data.status ?? 'PENDING',
    },
  });
const confirm = (paymentId: string, body: object, who: Who = 'OWNER') =>
  req('POST', `${base()}/${paymentId}/confirm`, who, body);
const paid = (amountCents: number, extra: object = {}) => ({
  amountCents,
  paidAt: iso(today()),
  method: 'CHECK',
  ...extra,
});

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-payments-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const [site, site2] = await Promise.all(
    ['un', 'deux'].map((n) =>
      prisma.site.create({
        data: { companyId, name: `Site ${n}`, address: 'x', publicSlug: `pay-${n}-${run}` },
      }),
    ),
  );
  siteId = site!.id;
  site2Id = site2!.id;
  const [tenant, tenant2] = await Promise.all(
    ['un', 'deux'].map((n) =>
      prisma.tenant.create({
        data: { companyId, firstName: 'Loc', lastName: n, email: `pay-${n}-${run}@example.test` },
      }),
    ),
  );
  tenantId = tenant!.id;
  tenant2Id = tenant2!.id;
  const lease = (sid: string, tid: string, ref: string) =>
    prisma.lease.create({
      data: {
        unit: {
          create: { siteId: sid, reference: ref, monthlyRentCents: 8500, depositCents: 8500 },
        },
        tenant: { connect: { id: tid } },
        startDate: day(1),
        monthlyRentCents: 8500,
        depositCents: 8500,
        paymentDay: 5,
        paymentReference: `LBX-${ref}-${run}`,
        status: 'ACTIVE',
      },
    });
  leaseId = (await lease(siteId, tenantId, 'P1')).id;
  lease2Id = (await lease(site2Id, tenant2Id, 'P2')).id;
  await app.ready();
  for (const who of ['OWNER', 'MANAGER', 'PARTNER', 'OUTSIDER'] as const) {
    tokens[who] = app.jwt.sign({ sub: users[who].id }, { expiresIn: 600 });
  }
});

afterAll(async () => {
  await app.close();
  await prisma.auditLog.deleteMany({ where: { companyId } });
  await prisma.document.deleteMany({ where: { companyId } });
  await deleteRun(prisma, run);
  await prisma.$disconnect();
  await rm(root, { recursive: true, force: true });
});

describe('suivi des paiements', () => {
  it('liste les échéances du mois avec leurs totaux, filtrables par statut, site et locataire', async () => {
    await prisma.payment.deleteMany({ where: { leaseId: { in: [leaseId, lease2Id] } } });
    await newPayment({ dueDate: day(5), status: 'PAID', amountPaidCents: 8500 });
    await newPayment({ dueDate: day(5), status: 'PARTIAL', amountPaidCents: 3000 });
    await newPayment({ leaseId: lease2Id, dueDate: day(10), status: 'LATE', amountDueCents: 6500 });
    await newPayment({ dueDate: addMonths(day(5), 1) }); // mois suivant : hors filtre

    const all = await req('GET', `${base()}?month=${MONTH}`, 'PARTNER');
    expect(all.statusCode, all.body).toBe(200);
    const list = all.json<PaymentList>();
    expect(list.items).toHaveLength(3);
    expect(list.items[0]!.lease.unit.site.name).toBe('Site un');
    expect(list.items[2]!.lease.tenant.lastName).toBe('deux');
    expect(list.totals).toEqual({
      count: 3,
      dueCents: 8500 + 8500 + 6500,
      paidCents: 8500 + 3000,
      remainingCents: 5500 + 6500,
      lateCents: 6500,
      byStatus: { PENDING: 0, PARTIAL: 1, PAID: 1, LATE: 1 },
    });

    const late = await req('GET', `${base()}?month=${MONTH}&status=LATE`, 'OWNER');
    expect(late.json<PaymentList>().items.map((p) => p.lease.id)).toEqual([lease2Id]);
    const bySite = await req('GET', `${base()}?month=${MONTH}&siteId=${site2Id}`, 'OWNER');
    expect(bySite.json<PaymentList>().totals.count).toBe(1);
    const byTenant = await req('GET', `${base()}?tenantId=${tenantId}`, 'OWNER');
    expect(byTenant.json<PaymentList>().totals.count).toBe(3);
    const byLease = await req('GET', `${base()}?leaseId=${lease2Id}`, 'OWNER');
    expect(byLease.json<PaymentList>().totals.count).toBe(1);
  });

  it('pagine sans perdre ni répéter d’échéance ; les totaux couvrent tout le filtre', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res = await req(
        'GET',
        `${base()}?tenantId=${tenantId}&limit=2${cursor ? `&cursor=${cursor}` : ''}`,
        'OWNER',
      );
      const page = res.json<PaymentList>();
      expect(page.totals.count).toBe(3);
      seen.push(...page.items.map((p) => p.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
  });

  it('refuse un filtre invalide et cache les échéances aux autres sociétés', async () => {
    expect((await req('GET', `${base()}?month=2031-13`, 'OWNER')).statusCode).toBe(400);
    expect((await req('GET', `${base()}?inconnu=1`, 'OWNER')).statusCode).toBe(400);
    expect((await req('GET', base(), 'OUTSIDER')).statusCode).toBe(404);
    const payment = await newPayment({});
    const other = await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } });
    const res = await req('GET', `/companies/${other.id}/payments/${payment.id}`, 'OUTSIDER');
    expect(res.statusCode).toBe(404);
  });
});

describe('export comptable', () => {
  /** Mois réservé à l'export : aucune autre échéance de ce fichier n'y tombe. */
  const EXPORT_MONTH = '2031-09';
  const due = (n: number) => new Date(`${EXPORT_MONTH}-0${n}T00:00:00.000Z`);
  const exportUrl = (q: string) => `${base()}/export?month=${EXPORT_MONTH}${q}`;
  const rows = (body: string) =>
    body
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n');

  beforeAll(async () => {
    const solded = await newPayment({ dueDate: due(5), status: 'PAID', amountPaidCents: 8500 });
    await prisma.payment.update({
      where: { id: solded.id },
      data: { paidAt: due(4), method: 'TRANSFER' },
    });
    await newPayment({ leaseId: lease2Id, dueDate: due(5), status: 'LATE' });
    await newPayment({ dueDate: due(6), amountDueCents: 4250 });
  });

  it('CSV du mois : en-tête, une ligne par échéance, nom du fichier, pour tous les rôles', async () => {
    const res = await req('GET', exportUrl(''), 'PARTNER');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="paiements-${companyCode(company.name)}-${EXPORT_MONTH}.csv"`,
    );
    expect(res.body.startsWith('\uFEFF')).toBe(true);
    const [header, ...lines] = rows(res.body);
    expect(header).toBe(
      'Société;Site;Box;Locataire;Type;Période;Montant dû;Montant payé;Date de paiement;Mode;Statut;N° de quittance',
    );
    expect(lines).toHaveLength(3);
    // Par date d'échéance, puis par box : P1 payé, P2 impayé (même jour), puis P1 du 6.
    expect(lines[0]).toMatch(
      /;Site un;P1;Loc un;Loyer;\d{4}-\d{2};85,00;85,00;04\/09\/2031;Virement;Payé;$/,
    );
    expect(lines[1]).toMatch(/;Site deux;P2;Loc deux;Loyer;\d{4}-\d{2};85,00;0,00;;;Impayé;$/);
    expect(lines[2]).toMatch(/;Site un;P1;Loc un;Loyer;\d{4}-\d{2};42,50;0,00;;;À recevoir;$/);
  });

  it('mêmes filtres que le suivi : statut, site, locataire', async () => {
    const count = async (q: string) =>
      rows((await req('GET', exportUrl(q), 'OWNER')).body).length - 1;
    expect(await count('&status=LATE')).toBe(1);
    expect(await count(`&siteId=${siteId}`)).toBe(2);
    expect(await count(`&tenantId=${tenant2Id}`)).toBe(1);
    expect(await count('&status=PARTIAL')).toBe(0);
  });

  it('refuse un filtre invalide, cache l’export aux autres sociétés', async () => {
    expect((await req('GET', `${base()}/export?month=2031-13`, 'OWNER')).statusCode).toBe(400);
    expect((await req('GET', exportUrl(''), 'OUTSIDER')).statusCode).toBe(404);
  });
});

describe('saisie d’un paiement reçu', () => {
  it('un paiement partiel, puis le solde : PARTIAL puis PAID, tracé', async () => {
    const payment = await newPayment({ dueDate: new Date(today().getTime() + 5 * DAY) });
    const first = await confirm(payment.id, paid(3000, { method: 'CASH' }), 'MANAGER');
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json<PaymentDetail>()).toMatchObject({
      status: 'PARTIAL',
      amountPaidCents: 3000,
      method: 'CASH',
      confirmedBy: { firstName: 'Test' },
    });

    const second = await confirm(payment.id, paid(5500, { method: 'TRANSFER' }));
    expect(second.json<PaymentDetail>()).toMatchObject({
      status: 'PAID',
      amountPaidCents: 8500,
      method: 'TRANSFER',
      paidAt: expect.stringContaining(iso(today())),
    });
    const logs = await prisma.auditLog.count({
      where: { entityId: payment.id, action: 'PAYMENT_CONFIRMED' },
    });
    expect(logs).toBe(2);
  });

  it('refuse plus que le reste dû, une échéance déjà payée, une date à venir', async () => {
    const payment = await newPayment({ amountPaidCents: 3000, status: 'PARTIAL' });
    const tooMuch = await confirm(payment.id, paid(5501));
    expect(tooMuch.statusCode).toBe(400);
    expect(tooMuch.json().error.code).toBe('PAYMENT_TOO_LARGE');
    expect(tooMuch.json().error.message).toContain('55,00');

    const future = await confirm(
      payment.id,
      paid(100, { paidAt: iso(new Date(today().getTime() + DAY)) }),
    );
    expect(future.statusCode).toBe(400);
    expect(future.json().error.details).toEqual([expect.objectContaining({ path: 'paidAt' })]);

    expect((await confirm(payment.id, paid(0))).statusCode).toBe(400);
    expect((await confirm(payment.id, paid(100, { method: 'DIRECT_DEBIT' }))).statusCode).toBe(400);

    await confirm(payment.id, paid(5500));
    const again = await confirm(payment.id, paid(100));
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('PAYMENT_ALREADY_PAID');
  });

  it('un paiement partiel sur une échéance dépassée la laisse en retard', async () => {
    const payment = await newPayment({ dueDate: pastDue(), status: 'LATE' });
    const res = await confirm(payment.id, paid(1000));
    expect(res.json<PaymentDetail>()).toMatchObject({ status: 'LATE', amountPaidCents: 1000 });
    const rest = await confirm(payment.id, paid(7500));
    expect(rest.json<PaymentDetail>().status).toBe('PAID');
  });

  it('deux saisies simultanées ne dépassent jamais le montant dû', async () => {
    const payment = await newPayment({});
    const results = await Promise.all([
      confirm(payment.id, paid(5000)),
      confirm(payment.id, paid(5000)),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 400]);
    expect(results.map((r) => r.json().error?.code).filter(Boolean)).toEqual(['PAYMENT_TOO_LARGE']);
    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(stored.amountPaidCents).toBe(5000);
  });

  it('la base refuse un montant qui ne tient plus, même lu avant une autre saisie', async () => {
    // Deux saisies qui ont lu l'échéance au même moment (reste : 85 €), la seconde écrivant
    // après la première : seule la garde de la base peut la refuser.
    const payment = await newPayment({});
    const member = await prisma.membership.findFirstOrThrow({ where: { companyId } });
    const input = {
      amountCents: 5000,
      paidAt: today(),
      method: 'CHECK' as const,
      confirmedById: member.userId,
    };
    const write = () => prisma.$transaction((tx) => addPayment(tx, payment, input, today()));
    expect(await write()).toBe(true);
    expect(await write()).toBe(false);
    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(stored).toMatchObject({ amountPaidCents: 5000, status: 'PARTIAL' });
  });

  it('l’associé ne saisit rien', async () => {
    const payment = await newPayment({});
    expect((await confirm(payment.id, paid(100), 'PARTNER')).statusCode).toBe(403);
  });
});

describe('annulation d’une saisie', () => {
  it('le propriétaire seul annule : tout est retiré, quittance comprise, et tracé', async () => {
    const payment = await newPayment({ dueDate: pastDue() });
    await confirm(payment.id, paid(8500));
    // Quittance émise à la saisie : elle doit disparaître avec l'annulation.
    const receipt = await prisma.document.findFirstOrThrow({
      where: { receiptPayment: { id: payment.id } },
    });
    const fileKey = receipt.fileKey;
    expect(existsSync(join(root, fileKey))).toBe(true);

    const url = `${base()}/${payment.id}/cancel-confirmation`;
    expect((await req('POST', url, 'MANAGER')).statusCode).toBe(403);
    const res = await req('POST', url, 'OWNER');
    expect(res.statusCode, res.body).toBe(200);
    // Échéance dépassée : elle redevient en retard, pas « à recevoir ».
    expect(res.json<PaymentDetail>()).toMatchObject({
      status: 'LATE',
      amountPaidCents: 0,
      paidAt: null,
      method: null,
      confirmedBy: null,
    });
    expect(await prisma.document.findUnique({ where: { id: receipt.id } })).toBeNull();
    expect(existsSync(join(root, fileKey))).toBe(false);
    expect(
      await prisma.auditLog.count({
        where: { entityId: payment.id, action: 'PAYMENT_CONFIRMATION_CANCELLED' },
      }),
    ).toBe(1);

    const again = await req('POST', url, 'OWNER');
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('PAYMENT_NOT_CONFIRMED');
  });
});

describe('tâche « passage en retard »', () => {
  it('passe en retard les échéances non soldées dépassées, dès le lendemain', async () => {
    const due = new Date(today().getTime() - DAY);
    const [pending, partial, paidOne, dueToday] = await Promise.all([
      newPayment({ dueDate: due }),
      newPayment({ dueDate: due, status: 'PARTIAL', amountPaidCents: 100 }),
      newPayment({ dueDate: due, status: 'PAID', amountPaidCents: 8500 }),
      newPayment({ dueDate: today() }),
    ]);
    await markLatePayments(prisma);
    const status = async (id: string) =>
      (await prisma.payment.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(pending.id)).toBe('LATE');
    expect(await status(partial.id)).toBe('LATE');
    expect(await status(paidOne.id)).toBe('PAID');
    expect(await status(dueToday.id)).toBe('PENDING');
    // Relancée : rien de plus.
    expect((await markLatePayments(prisma)).late).toBe(0);
  });
});

describe('quittances et reçus', () => {
  const receiptOf = async (paymentId: string) =>
    prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { receiptNumber: true, receiptDocument: { select: { id: true, fileKey: true } } },
    });
  const year = () => today().getUTCFullYear();
  let code = '';

  beforeAll(async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    code = (await import('../payments/receipt.ts')).companyCode(company.name);
  });

  it('loyer soldé : quittance numérotée, rangée, envoyée au locataire', async () => {
    mailer.sent.length = 0;
    const payment = await newPayment({});
    const res = await confirm(payment.id, paid(8500));
    expect(res.statusCode, res.body).toBe(200);
    const { receiptNumber, receiptDocument } = await receiptOf(payment.id);
    expect(receiptNumber).toMatch(new RegExp(`^${code}-${year()}-\\d{4}$`));
    expect(res.json<PaymentDetail>()).toMatchObject({
      receiptNumber,
      receiptDocumentId: receiptDocument!.id,
    });
    const document = await prisma.document.findUniqueOrThrow({
      where: { id: receiptDocument!.id },
    });
    expect(document).toMatchObject({ type: 'RECEIPT', leaseId, tenantId, isEncrypted: false });

    expect(mailer.sent).toHaveLength(1);
    const [mail] = mailer.sent;
    expect(mail!.to).toBe(`pay-un-${run}@example.test`);
    expect(mail!.subject).toMatch(/^Quittance de loyer – .+ – box P1$/);
    expect(mail!.attachments![0]!.filename).toBe(`${receiptNumber}-P1.pdf`);
    expect(mail!.attachments![0]!.content.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('numéros qui se suivent, sans trou, même émis en même temps', async () => {
    const payments = await Promise.all([newPayment({}), newPayment({}), newPayment({})]);
    await Promise.all(
      payments.map((p) =>
        prisma.payment.update({
          where: { id: p.id },
          data: { amountPaidCents: 8500, status: 'PAID' },
        }),
      ),
    );
    await Promise.all(payments.map((p) => issueReceipt(prisma, createDiskStorage(root), p.id)));
    const numbers = (
      await Promise.all(payments.map(async (p) => (await receiptOf(p.id)).receiptNumber!))
    )
      .map((n) => Number(n.split('-').pop()))
      .sort((a, b) => a - b);
    expect(numbers[1]).toBe(numbers[0]! + 1);
    expect(numbers[2]).toBe(numbers[0]! + 2);
    const sequence = await prisma.receiptSequence.findUniqueOrThrow({
      where: { companyId_year: { companyId, year: year() } },
    });
    expect(sequence.lastNumber).toBe(numbers[2]);
  });

  it('reçu partiel non numéroté, remplacé par la quittance au paiement complet', async () => {
    mailer.sent.length = 0;
    const payment = await newPayment({});
    await confirm(payment.id, paid(3000));
    const partial = await receiptOf(payment.id);
    expect(partial.receiptNumber).toBeNull();
    expect(partial.receiptDocument).not.toBeNull();
    expect(mailer.sent[0]!.subject).toMatch(/^Reçu de paiement – loyer de .+ – box P1$/);

    await confirm(payment.id, paid(5500));
    const full = await receiptOf(payment.id);
    expect(full.receiptNumber).not.toBeNull();
    expect(full.receiptDocument!.id).not.toBe(partial.receiptDocument!.id);
    expect(
      await prisma.document.findUnique({ where: { id: partial.receiptDocument!.id } }),
    ).toBeNull();
    expect(existsSync(join(root, partial.receiptDocument!.fileKey))).toBe(false);
    expect(mailer.sent[1]!.subject).toMatch(/^Quittance de loyer/);
  });

  it('dépôt de garantie : reçu de dépôt, sans numéro de quittance', async () => {
    mailer.sent.length = 0;
    const deposit = await prisma.payment.create({
      data: { leaseId: lease2Id, kind: 'DEPOSIT', dueDate: day(1), amountDueCents: 6500 },
    });
    await confirm(deposit.id, paid(6500));
    expect((await receiptOf(deposit.id)).receiptNumber).toBeNull();
    expect(mailer.sent[0]!.subject).toBe('Reçu de dépôt de garantie – box P2');
  });

  it('annulée puis ressaisie, la quittance garde son numéro', async () => {
    const payment = await newPayment({});
    await confirm(payment.id, paid(8500));
    const first = (await receiptOf(payment.id)).receiptNumber;
    await req('POST', `${base()}/${payment.id}/cancel-confirmation`, 'OWNER');
    expect((await receiptOf(payment.id)).receiptDocument).toBeNull();
    await confirm(payment.id, paid(8500));
    expect((await receiptOf(payment.id)).receiptNumber).toBe(first);
  });

  it('téléchargement : PDF pour tous les rôles, émis s’il manque, 404 sans paiement', async () => {
    const unpaid = await newPayment({});
    const url = (id: string) => `${base()}/${id}/receipt`;
    expect((await req('GET', url(unpaid.id), 'OWNER')).statusCode).toBe(404);

    // Payée avant P3 (données existantes) : pas encore de document.
    const old = await newPayment({ status: 'PAID', amountPaidCents: 8500 });
    const res = await req('GET', url(old.id), 'PARTNER');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    const { receiptNumber } = await receiptOf(old.id);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="${receiptNumber}-P1.pdf"`,
    );
    expect(res.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    // Second téléchargement : le même document, pas un nouveau numéro.
    await req('GET', url(old.id), 'OWNER');
    expect((await receiptOf(old.id)).receiptNumber).toBe(receiptNumber);
    expect((await req('GET', url(old.id), 'OUTSIDER')).statusCode).toBe(404);
  });
});

describe('relances', () => {
  const tenantMail = () => `pay-un-${run}@example.test`;
  const mine = (box: { sent: { to: string; subject: string }[] }) =>
    box.sent.filter((m) => m.to === tenantMail());
  /** Emails d'une échéance : leur objet porte le mois de l'échéance, propre à chacune ici. */
  const about = (box: { sent: { to: string; subject: string }[] }, period: Date | null) =>
    mine(box).filter((m) => m.subject.startsWith(`Loyer de ${monthLabel(period!)}`));
  const levels = async (paymentId: string) =>
    (await prisma.reminder.findMany({ where: { paymentId }, orderBy: { sentAt: 'asc' } })).map(
      (r) => r.level,
    );
  const late = (days: number, extra: object = {}) =>
    newPayment({
      dueDate: new Date(today().getTime() - days * DAY),
      status: 'LATE',
      ...extra,
    });

  it('tâche de 9 h : le niveau atteint, une seule fois, jusqu’au niveau 3', async () => {
    const box = createMemoryMailer();
    const payment = await late(5);
    await sendDueReminders(prisma, box);
    expect(await levels(payment.id)).toEqual([1]);
    expect(about(box, payment.period).map((m) => m.subject)).toEqual([
      expect.stringMatching(/: paiement en attente$/),
    ]);

    await sendDueReminders(prisma, box); // relancée le même jour : rien de plus
    expect(await levels(payment.id)).toEqual([1]);

    const in10 = new Date(Date.now() + 10 * DAY);
    const in25 = new Date(Date.now() + 25 * DAY);
    const in200 = new Date(Date.now() + 200 * DAY);
    await sendDueReminders(prisma, box, in10);
    await sendDueReminders(prisma, box, in25);
    await sendDueReminders(prisma, box, in200);
    expect(await levels(payment.id)).toEqual([1, 2, 3]);
    expect(about(box, payment.period).map((m) => m.subject.split(' : ').pop())).toEqual([
      'paiement en attente',
      expect.stringContaining('toujours en attente'),
      'merci de régulariser',
    ]);
  });

  it('rattrapage : à 20 jours de retard sans relance, seule la relance 2 part', async () => {
    const payment = await late(20);
    await sendDueReminders(prisma, createMemoryMailer());
    expect(await levels(payment.id)).toEqual([2]);
  });

  it('ni avant 5 jours, ni sur une échéance payée', async () => {
    const early = await late(4);
    const settled = await newPayment({
      dueDate: new Date(today().getTime() - 10 * DAY),
      status: 'PAID',
      amountPaidCents: 8500,
    });
    await sendDueReminders(prisma, createMemoryMailer());
    expect(await levels(early.id)).toEqual([]);
    expect(await levels(settled.id)).toEqual([]);
  });

  it('envoi en échec : rien n’est noté, la relance repart au passage suivant', async () => {
    const payment = await late(6);
    const broken = {
      async send(message: { to: string }) {
        if (message.to === tenantMail()) throw new Error('SMTP indisponible');
      },
    };
    await expect(sendDueReminders(prisma, broken)).rejects.toThrow(/non envoyée/);
    expect(await levels(payment.id)).toEqual([]);
    await sendDueReminders(prisma, createMemoryMailer());
    expect(await levels(payment.id)).toEqual([1]);
  });

  it('la base refuse un même niveau automatique deux fois, pas les relances manuelles', async () => {
    const payment = await late(6);
    await prisma.reminder.create({ data: { paymentId: payment.id, level: 1 } });
    await expect(
      prisma.reminder.create({ data: { paymentId: payment.id, level: 1 } }),
    ).rejects.toThrow();
    await prisma.reminder.create({ data: { paymentId: payment.id, level: 0 } });
    await prisma.reminder.create({ data: { paymentId: payment.id, level: 0 } });
    expect(await levels(payment.id)).toEqual([1, 0, 0]);
  });

  it('relance manuelle : échéance en retard seulement, une par 24 heures, tracée', async () => {
    mailer.sent.length = 0;
    const url = (id: string) => `${base()}/${id}/remind`;
    const pending = await newPayment({});
    const notLate = await req('POST', url(pending.id), 'OWNER');
    expect(notLate.statusCode).toBe(409);
    expect(notLate.json().error.code).toBe('PAYMENT_NOT_LATE');

    const payment = await late(17);
    expect((await req('POST', url(payment.id), 'PARTNER')).statusCode).toBe(403);
    const res = await req('POST', url(payment.id), 'MANAGER');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<PaymentDetail>().reminders).toEqual([
      expect.objectContaining({ level: 0, channel: 'EMAIL' }),
    ]);
    // Texte du retard atteint (17 jours : niveau 2), réponse à la société.
    expect(about(mailer, payment.period)).toEqual([
      expect.objectContaining({ subject: expect.stringMatching(/toujours en attente$/) }),
    ]);
    expect(
      await prisma.auditLog.count({ where: { entityId: payment.id, action: 'PAYMENT_REMINDED' } }),
    ).toBe(1);
    // La ligne du suivi porte la date de la relance et le contact du locataire.
    const sentAt = res.json<PaymentDetail>().reminders[0]!.sentAt;
    expect(res.json<PaymentDetail>().lastReminderAt).toBe(sentAt);
    const list = await req('GET', `${base()}?leaseId=${leaseId}&status=LATE&limit=200`, 'PARTNER');
    const row = list.json<PaymentList>().items.find((p) => p.id === payment.id)!;
    expect(row.lastReminderAt).toBe(sentAt);
    expect(row.lease.tenant).toMatchObject({
      email: `pay-un-${run}@example.test`,
      phone: null,
      paymentPreference: 'TRANSFER',
    });
    expect(row).not.toHaveProperty('reminders');

    const again = await req('POST', url(payment.id), 'OWNER');
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('REMINDER_TOO_SOON');

    // La relance manuelle n'empêche pas la relance automatique du niveau atteint.
    await sendDueReminders(prisma, createMemoryMailer());
    expect((await levels(payment.id)).sort()).toEqual([0, 2]);
  });
});
