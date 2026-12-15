import type { Dashboard, DashboardTodo } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import { dayTitle, expectedSince, freeBySite, headline, monthGrid, todoSummary } from './dashboard';

const person = { id: 'p', firstName: 'Thomas', lastName: 'Leroy' };
const late: DashboardTodo = {
  kind: 'LATE_PAYMENT',
  companyId: 'c1',
  id: 'r',
  payments: 1,
  tenant: person,
  unit: { id: 'u', reference: 'A03' },
  siteName: 'Les Box du Moulin',
  remainingCents: 5500,
  dueDate: '2026-11-28T00:00:00.000Z',
  daysLate: 12,
  method: 'TRANSFER',
  lastReminderAt: null,
};
const application: DashboardTodo = {
  kind: 'APPLICATION',
  companyId: 'c1',
  id: 'd',
  tenant: person,
  unit: { id: 'u', reference: 'B18', areaM2: 5, monthlyRentCents: 6500 },
  siteName: 'Box Saint-Michel',
  createdAt: '2026-12-09T08:00:00.000Z',
  documentsToReview: 2,
};

const base = (patch: Partial<Dashboard>): Dashboard => ({
  today: '2026-12-10',
  rentMonth: '2026-12',
  units: { total: 0, OCCUPIED: 0, PENDING: 0, FREE: 0, sites: 0, freeBySite: [] },
  rents: {
    expectedCents: 0,
    paidCents: 0,
    paid: { count: 0, cents: 0 },
    waiting: { count: 0, cents: 0 },
    late: { count: 0, cents: 0 },
    upcoming: { count: 0, cents: 0 },
  },
  todo: [],
  next7Days: [],
  calendar: { month: '2026-12', days: [] },
  ...patch,
});

describe('textes du tableau de bord', () => {
  it('phrase d’accueil : jour, choses à traiter, prochaine visite', () => {
    const visit = {
      kind: 'VISIT' as const,
      companyId: 'c1',
      id: 'v',
      date: '2026-12-12',
      startsAt: '2026-12-12T09:00:00.000Z', // 10 h à Paris
      visitor: { firstName: 'Nicolas', lastName: 'Perrin' },
      unit: null,
      siteName: 'Box Saint-Michel',
      status: 'TO_CONFIRM' as const,
    };
    expect(headline(base({ todo: [late, application, application], next7Days: [visit] }))).toBe(
      'Jeudi 10 décembre. 3 choses à traiter, dont 1 loyer en retard. Prochaine visite samedi à 10 h au Box Saint-Michel.',
    );
    expect(headline(base({}))).toBe('Jeudi 10 décembre. Rien à traiter pour le moment.');
    // Que des retards : on les compte en loyers, même regroupés par bail.
    expect(headline(base({ todo: [{ ...late, payments: 2 }] }))).toBe(
      'Jeudi 10 décembre. 2 loyers en retard.',
    );
    expect(todoSummary([{ ...late, payments: 2 }, application])).toEqual([
      '1 demande',
      '2 loyers en retard',
    ]);
  });

  it('résumé, mode attendu, box libres', () => {
    expect(todoSummary([late, application, application])).toEqual([
      '2 demandes',
      '1 loyer en retard',
    ]);
    expect(expectedSince('TRANSFER', 12)).toBe('virement attendu depuis 12 jours');
    expect(expectedSince('CHECK', 1)).toBe('chèque attendu depuis 1 jour');
    expect(
      freeBySite([
        { siteId: 'a', name: 'Moulin', free: 3 },
        { siteId: 'b', name: 'Saint-Michel', free: 1 },
      ]),
    ).toBe('Moulin : 3 · Saint-Michel : 1');
    expect(dayTitle('2026-12-14')).toBe('Lundi 14 décembre');
  });
});

describe('grille du calendrier', () => {
  it('décembre 2026 : commence le lundi 30 novembre, finit le dimanche 3 janvier', () => {
    const weeks = monthGrid('2026-12');
    expect(weeks).toHaveLength(5);
    expect(weeks[0]![0]).toEqual({ date: '2026-11-30', day: 30, inMonth: false });
    expect(weeks[0]![1]).toEqual({ date: '2026-12-01', day: 1, inMonth: true });
    expect(weeks[4]![6]).toEqual({ date: '2027-01-03', day: 3, inMonth: false });
  });

  it('février 2027 commence un lundi : pas de jour de janvier', () => {
    const weeks = monthGrid('2027-02');
    expect(weeks).toHaveLength(4);
    expect(weeks[0]![0]!.date).toBe('2027-02-01');
  });
});
