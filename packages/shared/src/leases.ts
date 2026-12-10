import { z } from 'zod';

export const LEASE_STATUSES = ['DRAFT', 'ACTIVE', 'ENDED'] as const;
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

/** Date sans heure, au format AAAA-MM-JJ (colonnes `@db.Date`). */
const day = z.iso.date({ error: 'Date invalide (AAAA-MM-JJ).' });
const cents = z.number().int().min(0).max(10_000_000);
/** Jour de paiement : 1 à 28, pour exister dans tous les mois (modèle de données). */
const paymentDay = z.number().int().min(1).max(28);

const endAfterStart = (v: { startDate?: string; endDate?: string | null }) =>
  !v.startDate || !v.endDate || v.endDate >= v.startDate;
const endAfterStartError = {
  error: 'La date de fin doit suivre la date de début.',
  path: ['endDate'],
};

/** Bail brouillon. Sans loyer ni dépôt, ceux du box sont repris. */
export const leaseCreateSchema = z
  .object({
    unitId: z.uuid(),
    tenantId: z.uuid(),
    startDate: day,
    endDate: day.nullable().optional(),
    monthlyRentCents: cents.optional(),
    depositCents: cents.optional(),
    paymentDay: paymentDay.default(1),
  })
  .strict()
  .refine(endAfterStart, endAfterStartError);
export type LeaseCreateInput = z.input<typeof leaseCreateSchema>;

/** Modification d'un bail brouillon : dates, loyer, dépôt, jour de paiement. */
export const leaseUpdateSchema = z
  .object({
    startDate: day,
    endDate: day.nullable(),
    monthlyRentCents: cents,
    depositCents: cents,
    paymentDay,
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' })
  .refine(endAfterStart, endAfterStartError);
export type LeaseUpdateInput = z.input<typeof leaseUpdateSchema>;

/** Fin d'un bail actif : la date peut être passée, du jour ou à venir. */
export const leaseEndSchema = z.object({ endDate: day }).strict();
export type LeaseEndInput = z.input<typeof leaseEndSchema>;

export const leaseListQuerySchema = z
  .object({
    status: z.enum(LEASE_STATUSES).optional(),
    siteId: z.uuid().optional(),
    tenantId: z.uuid().optional(),
  })
  .strict();
