import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PaymentDetail, PaymentList } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { createDiskStorage, newFileKey } from '../files/storage.ts';
import { addMonths } from '../leases/lifecycle.ts';
import { addPayment, markLatePayments } from '../payments/status.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('payments');
const DAY = 24 * 60 * 60 * 1000;
let root = '';
let app: ReturnType<typeof buildApp>;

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
  app = buildApp({ prisma, storage: createDiskStorage(root) });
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
    // Quittance de la saisie (générée par P3) : elle doit disparaître avec l'annulation.
    const fileKey = newFileKey();
    await createDiskStorage(root).put(fileKey, Buffer.from('%PDF-1.4'));
    const receipt = await prisma.document.create({
      data: {
        companyId,
        leaseId,
        type: 'RECEIPT',
        fileKey,
        mimeType: 'application/pdf',
        sizeBytes: 8,
        receiptPayment: { connect: { id: payment.id } },
      },
    });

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
