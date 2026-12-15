import { z } from 'zod';

/** Mois du calendrier du tableau de bord (AAAA-MM) ; le mois en cours à Paris par défaut. */
export const dashboardQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: 'Mois invalide (AAAA-MM).' })
      .optional(),
  })
  .strict();

type Person = { id: string; firstName: string; lastName: string };
type UnitRef = { id: string; reference: string };

/** Ligne « À traiter », du plus urgent au moins urgent. */
export type DashboardTodo =
  | {
      /** Retards d'un même bail, regroupés : `id` et `dueDate` sont ceux du plus ancien. */
      kind: 'LATE_PAYMENT';
      id: string;
      /** Société du bail : la vue « Toutes les sociétés » (W21) y mène. */
      companyId: string;
      /** Nombre d'échéances en retard sur ce bail. */
      payments: number;
      tenant: Person;
      unit: UnitRef;
      siteName: string;
      remainingCents: number;
      dueDate: string;
      daysLate: number;
      method: 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT';
      lastReminderAt: string | null;
    }
  | {
      kind: 'VISIT';
      id: string;
      companyId: string;
      visitor: Omit<Person, 'id'>;
      unit: UnitRef | null;
      siteName: string;
      startsAt: string;
    }
  | {
      kind: 'APPLICATION';
      id: string;
      companyId: string;
      tenant: Person;
      unit: UnitRef & { areaM2: number | null; monthlyRentCents: number };
      siteName: string;
      createdAt: string;
      /** Pièces déposées qui attendent une vérification. */
      documentsToReview: number;
    };

/** Évènement des sept prochains jours (les retards sont dans `todo`). */
export type DashboardEvent =
  | {
      kind: 'VISIT';
      id: string;
      companyId: string;
      date: string;
      startsAt: string;
      visitor: Omit<Person, 'id'>;
      unit: UnitRef | null;
      siteName: string;
      status: 'TO_CONFIRM' | 'CONFIRMED' | 'RESCHEDULED';
    }
  | { kind: 'DUE'; date: string; count: number; remainingCents: number }
  | {
      kind: 'LEASE_END';
      id: string;
      companyId: string;
      date: string;
      tenant: Person;
      unit: UnitRef;
    };

export type CalendarKind = 'DUE' | 'VISIT' | 'REMINDER' | 'LEASE_END';

export type RentBucket = { count: number; cents: number };

export type Dashboard = {
  /** Jour de Paris (AAAA-MM-JJ). */
  today: string;
  /** Mois des loyers (le mois en cours). */
  rentMonth: string;
  units: {
    total: number;
    OCCUPIED: number;
    PENDING: number;
    FREE: number;
    sites: number;
    freeBySite: { siteId: string; name: string; free: number }[];
  };
  /** Loyers du mois en cours (dépôts exclus). */
  rents: {
    expectedCents: number;
    paidCents: number;
    paid: RentBucket;
    /** Échéance passée ou du jour, pas encore confirmée, pas encore en retard. */
    waiting: RentBucket;
    late: RentBucket;
    /** Échéance à venir dans le mois. */
    upcoming: RentBucket;
  };
  /** Vue « Toutes les sociétés » (`GET /me/dashboard`, W21) : les loyers du mois de chacune. */
  companies?: { id: string; name: string; rents: Dashboard['rents'] }[];
  todo: DashboardTodo[];
  next7Days: DashboardEvent[];
  /** Mois affiché par le calendrier et ses jours marqués. */
  calendar: { month: string; days: { date: string; kinds: CalendarKind[] }[] };
};
