import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isUniqueViolation } from '../errors.ts';
import { firstPayments } from '../leases/lifecycle.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';
import { createMonthlyPayments } from './monthly.ts';

const prisma = new PrismaClient();
const run = runId('monthly');
let companyId = '';
let siteId = '';
let tenantId = '';
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
/** Le 1er février 2027 à 7 h à Paris. */
const FEB = new Date('2027-02-01T06:00:00.000Z');
const scope = () => ({ tenant: { companyId } });
const job = (now: Date) => createMonthlyPayments(prisma, now, scope());

let counter = 0;
async function lease(
  data: {
    startDate: string;
    endDate?: string;
    status?: 'DRAFT' | 'ACTIVE' | 'ENDED';
    paymentDay?: number;
  },
  rent = 6500,
) {
  const unit = await prisma.unit.create({
    data: { siteId, reference: `M${++counter}`, monthlyRentCents: rent },
  });
  const created = await prisma.lease.create({
    data: {
      unitId: unit.id,
      tenantId,
      startDate: day(data.startDate),
      endDate: data.endDate ? day(data.endDate) : null,
      status: data.status ?? 'ACTIVE',
      paymentDay: data.paymentDay ?? 1,
      monthlyRentCents: rent,
      depositCents: 6500,
      paymentReference: `M-${counter}-${run}`,
    },
  });
  // Comme l'activation (A5) : dépôt et premier loyer.
  if (created.status !== 'DRAFT') {
    await prisma.payment.createMany({ data: firstPayments(created) });
  }
  return created;
}
const rents = (leaseId: string) =>
  prisma.payment.findMany({
    where: { leaseId, kind: 'RENT' },
    orderBy: { period: 'asc' },
    select: { period: true, dueDate: true, amountDueCents: true, status: true },
  });

beforeAll(async () => {
  const { company } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  siteId = (
    await prisma.site.create({
      data: { companyId, name: 'Site mensuel', address: '1 rue', publicSlug: `mensuel-${run}` },
    })
  ).id;
  tenantId = (await prisma.tenant.findFirstOrThrow({ where: { companyId } })).id;
});

afterAll(async () => {
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('création des échéances du mois', () => {
  it('crée le loyer du mois, au montant du bail et au jour de paiement, sans doublon', async () => {
    const l = await lease({ startDate: '2027-01-15', paymentDay: 5 }, 8500);
    // En janvier, le premier loyer existe déjà (activation) : rien à créer.
    expect(await job(new Date('2027-01-20T10:00:00Z'))).toEqual({ period: '2027-01', created: 0 });

    const first = await job(FEB);
    expect(first.period).toBe('2027-02');
    expect(first.created).toBeGreaterThanOrEqual(1);
    expect(await rents(l.id)).toEqual([
      {
        period: day('2027-01-01'),
        dueDate: day('2027-01-15'),
        amountDueCents: 8500,
        status: 'PENDING',
      },
      {
        period: day('2027-02-01'),
        dueDate: day('2027-02-05'),
        amountDueCents: 8500,
        status: 'PENDING',
      },
    ]);
    // Relancée : rien de plus.
    expect((await job(FEB)).created).toBe(0);
    expect(await rents(l.id)).toHaveLength(2);
  });

  it('deux lancements simultanés ne créent qu’une échéance par bail', async () => {
    const l = await lease({ startDate: '2027-01-01' });
    const MARCH = new Date('2027-03-01T05:00:00Z');
    const results = await Promise.all([job(MARCH), job(MARCH), job(MARCH)]);
    expect(
      await prisma.payment.count({
        where: { leaseId: l.id, kind: 'RENT', period: day('2027-03-01') },
      }),
    ).toBe(1);
    const total = await prisma.payment.count({
      where: { lease: scope(), period: day('2027-03-01') },
    });
    expect(results.reduce((n, r) => n + r.created, 0)).toBe(total);
  });

  it('suit le mois de Paris, pas celui de UTC', async () => {
    const l = await lease({ startDate: '2027-03-15' });
    // 31 mars 23 h 30 UTC = 1er avril 1 h 30 à Paris.
    expect((await job(new Date('2027-03-31T23:30:00Z'))).period).toBe('2027-04');
    expect((await rents(l.id)).map((r) => r.period)).toEqual([
      day('2027-03-01'),
      day('2027-04-01'),
    ]);
  });

  it('ignore les brouillons, les baux terminés et ceux qui commencent plus tard', async () => {
    const draft = await lease({ startDate: '2027-01-01', status: 'DRAFT' });
    const ended = await lease({ startDate: '2026-10-01', endDate: '2026-12-31', status: 'ENDED' });
    const later = await lease({ startDate: '2027-03-10' });
    await job(FEB);
    expect(await rents(draft.id)).toEqual([]);
    expect((await rents(ended.id)).map((r) => r.period)).toEqual([day('2026-10-01')]);
    expect((await rents(later.id)).map((r) => r.period)).toEqual([day('2027-03-01')]);
  });

  it('ne facture pas le mois d’un bail qui finit le 1er, mais facture celui qui finit dans le mois', async () => {
    // Encore actifs : la tâche de fin des baux ne les a pas encore traités.
    const endsFirst = await lease({ startDate: '2027-01-01', endDate: '2027-02-01' });
    const endsMid = await lease({ startDate: '2027-01-01', endDate: '2027-02-15' });
    await job(FEB);
    expect(await rents(endsFirst.id)).toHaveLength(1);
    expect((await rents(endsMid.id)).map((r) => r.period)).toEqual([
      day('2027-01-01'),
      day('2027-02-01'),
    ]);
  });

  it('ne crée jamais de dépôt de garantie ; la base en refuse un second', async () => {
    const l = await lease({ startDate: '2027-01-01' });
    await job(FEB);
    await job(new Date('2027-03-02T08:00:00Z'));
    expect(await prisma.payment.count({ where: { leaseId: l.id, kind: 'DEPOSIT' } })).toBe(1);
    const second = await prisma.payment
      .create({
        data: { leaseId: l.id, kind: 'DEPOSIT', amountDueCents: 1, dueDate: day('2027-03-01') },
      })
      .catch((e: unknown) => e);
    expect(isUniqueViolation(second)).toBe(true);
  });

  it('ne fait rien sans bail', async () => {
    expect(
      await createMonthlyPayments(prisma, FEB, { id: '00000000-0000-4000-8000-000000000000' }),
    ).toEqual({
      period: '2027-02',
      created: 0,
    });
  });
});
