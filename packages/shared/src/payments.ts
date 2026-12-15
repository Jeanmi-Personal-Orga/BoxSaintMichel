import { z } from 'zod';
import type { Payment } from './leases.ts';
import { BETA_PAYMENT_METHODS } from './tenants.ts';

export const PAYMENT_STATUSES = ['PENDING', 'PARTIAL', 'PAID', 'LATE'] as const;

const day = z.iso.date({ error: 'Date invalide (AAAA-MM-JJ).' });

/**
 * Paiement reçu, saisi par le propriétaire (document Paiements, « Saisie »). En bêta : chèque,
 * espèces ou virement. Le montant ne peut pas dépasser le reste dû : l'API le vérifie.
 */
export const paymentConfirmSchema = z
  .object({
    amountCents: z.number().int().min(1, { error: 'Indiquez le montant reçu.' }).max(10_000_000),
    paidAt: day,
    method: z.enum(BETA_PAYMENT_METHODS, { error: 'Choisissez le mode de paiement.' }),
  })
  .strict();
export type PaymentConfirmInput = z.input<typeof paymentConfirmSchema>;

/** Filtres du suivi des paiements. `month` (AAAA-MM) porte sur la date d'échéance. */
export const paymentListQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: 'Mois invalide (AAAA-MM).' })
      .optional(),
    status: z.enum(PAYMENT_STATUSES).optional(),
    siteId: z.uuid().optional(),
    tenantId: z.uuid().optional(),
    leaseId: z.uuid().optional(),
    cursor: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict();
export type PaymentListQuery = z.input<typeof paymentListQuerySchema>;

// ─── Réponses de l'API ───────────────────────────────────────────────────────

/** Échéance avec son bail, son box et son locataire : une ligne du suivi des paiements. */
export type PaymentListItem = Payment & {
  /** Numéro de la quittance, une fois le loyer soldé. */
  receiptNumber: string | null;
  /** Document de la quittance ou du reçu (type RECEIPT), s'il a été émis. */
  receiptDocumentId: string | null;
  /** Vue « Toutes les sociétés » (`GET /me/payments`, W21) : la société de l'échéance. */
  company?: { id: string; name: string };
  lease: {
    id: string;
    paymentReference: string;
    unit: { id: string; reference: string; site: { id: string; name: string } };
    tenant: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      phone: string | null;
      /** Mode de paiement annoncé par le locataire. */
      paymentPreference: 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT';
    };
  };
  /** Dernière relance envoyée, automatique ou manuelle. */
  lastReminderAt: string | null;
};

/** Totaux de toutes les échéances du filtre (pas seulement de la page), en centimes. */
export type PaymentTotals = {
  count: number;
  dueCents: number;
  paidCents: number;
  /** Reste dû, toutes échéances non soldées confondues. */
  remainingCents: number;
  /** Reste dû des échéances en retard. */
  lateCents: number;
  byStatus: Record<(typeof PAYMENT_STATUSES)[number], number>;
};

export type PaymentList = {
  totals: PaymentTotals;
  items: PaymentListItem[];
  nextCursor: string | null;
};

export type PaymentDetail = PaymentListItem & {
  confirmedBy: { firstName: string; lastName: string } | null;
  reminders: { id: string; level: number; channel: string; sentAt: string }[];
};
