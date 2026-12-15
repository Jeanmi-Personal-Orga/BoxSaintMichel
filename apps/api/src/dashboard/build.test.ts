import type { DashboardTodo } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import { calendarDays, groupLateByLease, parisDay, rentBuckets, sortTodo } from './build.ts';

const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

describe('loyers du mois', () => {
  const today = day('2026-12-11');
  const rent = (
    status: 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE',
    due: string,
    paid = 0,
    amount = 8500,
  ) => ({ status, dueDate: day(due), amountDueCents: amount, amountPaidCents: paid });

  it('payé, en attente, en retard, à venir ; attendu et encaissé', () => {
    const rents = rentBuckets(
      [
        rent('PAID', '2026-12-05', 8500),
        rent('PAID', '2026-12-01', 5500, 5500),
        rent('PENDING', '2026-12-11'), // échéance du jour : en attente
        rent('PARTIAL', '2026-12-10', 3000), // payée en partie, échue : en attente pour le reste
        rent('LATE', '2026-12-05', 1000),
        rent('PENDING', '2026-12-15'), // à venir
        rent('PARTIAL', '2026-12-20', 500), // à venir pour le reste
      ],
      today,
    );
    expect(rents.paid).toEqual({ count: 2, cents: 14000 });
    expect(rents.waiting).toEqual({ count: 2, cents: 8500 + 5500 });
    expect(rents.late).toEqual({ count: 1, cents: 7500 });
    expect(rents.upcoming).toEqual({ count: 2, cents: 8500 + 8000 });
    expect(rents.expectedCents).toBe(8500 * 6 + 5500);
    expect(rents.paidCents).toBe(8500 + 5500 + 3000 + 1000 + 500);
  });

  it('mois sans loyer : tout à zéro', () => {
    expect(rentBuckets([], today)).toEqual({
      expectedCents: 0,
      paidCents: 0,
      paid: { count: 0, cents: 0 },
      waiting: { count: 0, cents: 0 },
      late: { count: 0, cents: 0 },
      upcoming: { count: 0, cents: 0 },
    });
  });
});

describe('à traiter', () => {
  const person = { id: 'p', firstName: 'A', lastName: 'B' };
  const unit = { id: 'u', reference: 'A01' };
  const late = (id: string, daysLate: number): DashboardTodo => ({
    kind: 'LATE_PAYMENT',
    companyId: 'c1',
    id,
    payments: 1,
    tenant: person,
    unit,
    siteName: 'S',
    remainingCents: 1,
    dueDate: '2026-12-01',
    daysLate,
    method: 'CHECK',
    lastReminderAt: null,
  });
  const visit = (id: string, startsAt: string): DashboardTodo => ({
    kind: 'VISIT',
    companyId: 'c1',
    id,
    visitor: { firstName: 'V', lastName: 'W' },
    unit: null,
    siteName: 'S',
    startsAt,
  });
  const application = (id: string, createdAt: string): DashboardTodo => ({
    kind: 'APPLICATION',
    companyId: 'c1',
    id,
    tenant: person,
    unit: { ...unit, areaM2: 5, monthlyRentCents: 6500 },
    siteName: 'S',
    createdAt,
    documentsToReview: 0,
  });

  it('retards (le plus ancien d’abord), visites (la plus proche), demandes (la plus ancienne)', () => {
    const sorted = sortTodo([
      application('d2', '2026-12-10T08:00:00Z'),
      visit('v2', '2026-12-14T09:00:00Z'),
      late('r1', 3),
      application('d1', '2026-12-01T08:00:00Z'),
      visit('v1', '2026-12-12T09:00:00Z'),
      late('r2', 40),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['r2', 'r1', 'v1', 'v2', 'd1', 'd2']);
  });
});

describe('retards regroupés par bail', () => {
  const row = (leaseId: string, id: string, daysLate: number, lastReminderAt: string | null) => ({
    kind: 'LATE_PAYMENT' as const,
    companyId: 'c1',
    leaseId,
    id,
    tenant: { id: 't', firstName: 'A', lastName: 'B' },
    unit: { id: 'u', reference: 'A03' },
    siteName: 'S',
    remainingCents: 8500,
    dueDate: `d-${id}`,
    daysLate,
    method: 'TRANSFER' as const,
    lastReminderAt,
  });

  it('additionne les restes, garde le retard le plus ancien et la relance la plus récente', () => {
    const grouped = groupLateByLease([
      row('L1', 'nov', 36, '2026-11-20T08:00:00.000Z'),
      row('L2', 'autre', 6, null),
      row('L1', 'dec', 6, '2026-12-10T08:00:00.000Z'),
    ]);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({
      id: 'nov',
      dueDate: 'd-nov',
      payments: 2,
      remainingCents: 17000,
      daysLate: 36,
      lastReminderAt: '2026-12-10T08:00:00.000Z',
    });
    expect(grouped[0]).not.toHaveProperty('leaseId');
    expect(grouped[1]).toMatchObject({ id: 'autre', payments: 1 });
  });
});

describe('calendrier', () => {
  it('un jour par date, sortes sans doublon dans l’ordre de la légende', () => {
    expect(
      calendarDays([
        { date: '2026-12-12', kind: 'LEASE_END' },
        { date: '2026-12-05', kind: 'DUE' },
        { date: '2026-12-12', kind: 'VISIT' },
        { date: '2026-12-05', kind: 'DUE' },
        { date: '2026-12-12', kind: 'DUE' },
      ]),
    ).toEqual([
      { date: '2026-12-05', kinds: ['DUE'] },
      { date: '2026-12-12', kinds: ['DUE', 'VISIT', 'LEASE_END'] },
    ]);
  });

  it('jour de Paris d’un instant : 23 h 30 UTC est déjà le lendemain en hiver', () => {
    expect(parisDay(new Date('2026-12-11T23:30:00Z'))).toBe('2026-12-12');
    expect(parisDay(new Date('2026-07-11T21:30:00Z'))).toBe('2026-07-11');
  });
});
