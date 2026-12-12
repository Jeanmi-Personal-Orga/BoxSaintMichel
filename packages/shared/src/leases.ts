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

// ─── Réponses de l'API ───────────────────────────────────────────────────────

export type PaymentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';
export type PaymentMethod = 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT';

/** Échéance : loyer d'un mois (`period` = 1er du mois) ou dépôt de garantie. */
export type Payment = {
  id: string;
  kind: 'RENT' | 'DEPOSIT';
  period: string | null;
  dueDate: string;
  amountDueCents: number;
  amountPaidCents: number;
  status: PaymentStatus;
  paidAt: string | null;
  method: PaymentMethod | null;
};

export type Lease = {
  id: string;
  status: LeaseStatus;
  /** Dates sans heure : « AAAA-MM-JJT00:00:00.000Z ». */
  startDate: string;
  endDate: string | null;
  monthlyRentCents: number;
  depositCents: number;
  paymentDay: number;
  paymentReference: string;
  signatureMode: string;
  signedAt: string | null;
  createdAt: string;
  unitId: string;
  tenantId: string;
  unit: {
    id: string;
    reference: string;
    status: 'FREE' | 'PENDING' | 'OCCUPIED';
    site: { id: string; name: string };
  };
  tenant: { id: string; firstName: string; lastName: string; email: string };
};

export type LeaseDetail = Lease & { payments: Payment[] };

/** Signature simulée du bail par le locataire (`POST /me/applications/:applicationId/sign`). */
export const leaseSignSchema = z
  .object({
    fullName: z.string().trim().min(1, { error: 'Écrivez votre nom et votre prénom.' }).max(200),
    acceptTerms: z.literal(true, { error: 'Cochez la case pour confirmer avoir lu le bail.' }),
  })
  .strict();
export type LeaseSignInput = z.infer<typeof leaseSignSchema>;

// ─── Texte du bail ─────────────────────────────────────────────────────────
// Repris tel quel par la page « Votre bail » et par le PDF du bail : les deux disent la même chose.

/** Durée d'un bail sans date de fin. */
export const LEASE_OPEN_DURATION = 'Au mois, renouvelable';
/** Préavis, pour le locataire comme pour le bailleur. */
export const LEASE_NOTICE = 'Un mois';
/** Conditions du bail, sous le tableau des conditions principales. */
export const LEASE_CLAUSES = [
  'Le locataire utilise le box pour y entreposer des biens personnels ou professionnels, à l’exclusion de toute matière dangereuse, inflammable ou illicite, et de toute occupation comme logement.',
  'Le loyer est payé d’avance chaque mois. Le dépôt de garantie est rendu dans le mois qui suit la remise des clés ou du code, déduction faite des sommes dues. Chaque partie peut mettre fin au bail avec un préavis d’un mois.',
] as const;
