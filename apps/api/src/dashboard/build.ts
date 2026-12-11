// Calculs du tableau de bord, sans base de données : la route lit les lignes, ces fonctions les
// rangent. Les dates `@db.Date` sont à minuit UTC ; « aujourd'hui » est le jour de Paris.
import type { CalendarKind, Dashboard, DashboardTodo, RentBucket } from '@loumybox/shared';

type RentRow = {
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';
  dueDate: Date;
  amountDueCents: number;
  amountPaidCents: number;
};

const bucket = (): RentBucket => ({ count: 0, cents: 0 });

/**
 * Loyers du mois : payés (montant encaissé), en attente (échéance passée ou du jour, pas encore
 * en retard), en retard et à venir (reste dû). Une échéance payée en partie compte dans son
 * groupe pour son reste ; ce qu'elle a déjà reçu compte dans `paidCents`.
 */
export function rentBuckets(rows: RentRow[], today: Date): Dashboard['rents'] {
  const rents = {
    expectedCents: 0,
    paidCents: 0,
    paid: bucket(),
    waiting: bucket(),
    late: bucket(),
    upcoming: bucket(),
  };
  for (const r of rows) {
    rents.expectedCents += r.amountDueCents;
    rents.paidCents += r.amountPaidCents;
    const target =
      r.status === 'PAID'
        ? rents.paid
        : r.status === 'LATE'
          ? rents.late
          : r.dueDate > today
            ? rents.upcoming
            : rents.waiting;
    target.count += 1;
    target.cents += r.status === 'PAID' ? r.amountPaidCents : r.amountDueCents - r.amountPaidCents;
  }
  return rents;
}

/** Jours entiers entre deux dates `@db.Date` (b - a). */
export const daysBetween = (a: Date, b: Date) =>
  Math.round((b.getTime() - a.getTime()) / 86_400_000);

/**
 * « À traiter », du plus urgent au moins urgent : les loyers en retard (le plus ancien d'abord),
 * les visites à confirmer (la plus proche d'abord), puis les demandes (la plus ancienne d'abord).
 */
export function sortTodo(items: DashboardTodo[]) {
  const rank = { LATE_PAYMENT: 0, VISIT: 1, APPLICATION: 2 } as const;
  const key = (t: DashboardTodo) =>
    t.kind === 'LATE_PAYMENT'
      ? -t.daysLate
      : Date.parse(t.kind === 'VISIT' ? t.startsAt : t.createdAt);
  return [...items].sort((a, b) => rank[a.kind] - rank[b.kind] || key(a) - key(b));
}

type LateTodo = Extract<DashboardTodo, { kind: 'LATE_PAYMENT' }>;

/**
 * Un seul « à traiter » par bail : les échéances en retard (lues de la plus ancienne à la plus
 * récente) s'additionnent ; le retard compté est celui de la plus ancienne, la relance la plus
 * récente est retenue.
 */
export function groupLateByLease(rows: (Omit<LateTodo, 'payments'> & { leaseId: string })[]) {
  const byLease = new Map<string, LateTodo>();
  for (const { leaseId, ...row } of rows) {
    const seen = byLease.get(leaseId);
    if (!seen) {
      byLease.set(leaseId, { ...row, payments: 1 });
      continue;
    }
    seen.payments += 1;
    seen.remainingCents += row.remainingCents;
    if (row.daysLate > seen.daysLate) {
      seen.id = row.id;
      seen.dueDate = row.dueDate;
      seen.daysLate = row.daysLate;
    }
    if (row.lastReminderAt && (!seen.lastReminderAt || row.lastReminderAt > seen.lastReminderAt)) {
      seen.lastReminderAt = row.lastReminderAt;
    }
  }
  return [...byLease.values()];
}

const KIND_ORDER: CalendarKind[] = ['DUE', 'VISIT', 'REMINDER', 'LEASE_END'];

/** Jours marqués du calendrier : un jour par date, chaque sorte une fois, dans l'ordre de la légende. */
export function calendarDays(marks: { date: string; kind: CalendarKind }[]) {
  const days = new Map<string, Set<CalendarKind>>();
  for (const { date, kind } of marks) {
    if (!days.has(date)) days.set(date, new Set());
    days.get(date)!.add(kind);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, kinds]) => ({ date, kinds: KIND_ORDER.filter((k) => kinds.has(k)) }));
}

const PARIS_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' });
/** Jour de Paris (AAAA-MM-JJ) d'un instant : une visite à 0 h 30 à Paris tombe le bon jour. */
export const parisDay = (instant: Date) => PARIS_DAY.format(instant);
/** Jour (AAAA-MM-JJ) d'une date `@db.Date`. */
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);
