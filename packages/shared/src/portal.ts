import { z } from 'zod';
import type { DocumentType } from './documents.ts';
import type { PAYMENT_STATUSES } from './payments.ts';
import type { SiteAccess } from './sites.ts';
import { BETA_PAYMENT_METHODS, type PaymentPreference } from './tenants.ts';

// Portail locataire (W11) : routes /tenant/*, rôle locataire, seulement ses propres baux.

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .()-]{6,20}$/, { error: 'Numéro de téléphone invalide.' });

/** Coordonnées et préférence de paiement du locataire (`PATCH /tenant/profile`). */
export const tenantProfileSchema = z
  .object({
    phone: phone.nullable(),
    paymentPreference: z.enum(BETA_PAYMENT_METHODS),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type TenantProfileInput = z.input<typeof tenantProfileSchema>;

/** Message au propriétaire (`POST /tenant/messages`). */
export const tenantMessageSchema = z
  .object({
    leaseId: z.uuid(),
    subject: z.string().trim().min(1, { error: 'Indiquez un objet.' }).max(150),
    body: z.string().trim().min(1, { error: 'Écrivez votre message.' }).max(5000),
  })
  .strict();
export type TenantMessageInput = z.input<typeof tenantMessageSchema>;

/** Un bail vu par son locataire (`GET /tenant/leases`). */
export type TenantLease = {
  id: string;
  status: 'DRAFT' | 'ACTIVE' | 'ENDED';
  startDate: string;
  endDate: string | null;
  monthlyRentCents: number;
  depositCents: number;
  paymentDay: number;
  paymentReference: string;
  signedAt: string | null;
  paymentPreference: PaymentPreference;
  /** Donné une fois le bail actif et un premier paiement reçu. */
  accessCode: string | null;
  firstPaymentReceived: boolean;
  /** Le site demande une attestation d'assurance et le locataire n'en a aucune en cours (W17). */
  insuranceNeeded: boolean;
  unit: {
    reference: string;
    areaM2: number | null;
    site: {
      name: string;
      address: string;
      publicSlug: string;
      isPublic: boolean;
      /** Horaires d'accès (W19), sous le code. */
      access: SiteAccess | null;
    };
  };
  company: {
    name: string;
    contact: { name: string; email: string; phone: string | null } | null;
    /** Coordonnées bancaires, pour un virement. */
    bank: { iban: string; bic: string | null } | null;
  };
  /** Prochaine échéance non soldée. */
  nextPayment: TenantPayment | null;
};

/** Une échéance vue par le locataire (`GET /tenant/payments`). */
export type TenantPayment = {
  id: string;
  leaseId: string;
  kind: 'RENT' | 'DEPOSIT';
  period: string | null;
  amountDueCents: number;
  amountPaidCents: number;
  dueDate: string;
  paidAt: string | null;
  method: 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT' | null;
  status: (typeof PAYMENT_STATUSES)[number];
  unitReference: string;
  /** Quittance (loyer soldé) ou reçu (paiement partiel) téléchargeable. */
  hasReceipt: boolean;
  receiptNumber: string | null;
};

/** Un document du locataire (`GET /tenant/documents`). */
export type TenantDocument = {
  id: string;
  type: DocumentType;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  unitReference: string | null;
  siteName: string | null;
  /** Pièce déposée par le locataire lui-même (demande de location ou espace locataire). */
  sentByMe: boolean;
  /** Revue par le propriétaire, pour les pièces déposées par le locataire ; null sinon. */
  reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED' | null;
  /** Fin de validité (AAAA-MM-JJ), pour une attestation d'assurance. */
  validUntil: string | null;
};

/** Invitation au portail, vue avant de l'accepter (`GET /tenant-invitations/:token`). */
export type TenantInvitationView = {
  email: string;
  firstName: string;
  companyName: string;
  units: string[];
  /** Un compte existe déjà avec cette adresse : se connecter plutôt que créer un compte. */
  accountExists: boolean;
};

/** État du portail d'une fiche locataire, côté propriétaire. */
export type TenantPortalStatus = 'LINKED' | 'INVITED' | 'NONE';
