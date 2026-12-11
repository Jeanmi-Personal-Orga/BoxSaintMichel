import { z } from 'zod';
import { emailSchema } from './auth.ts';
import type {
  CandidateDocument,
  CandidateDocumentRequest,
  DocumentRequirement,
} from './documents.ts';
import type { Payment } from './leases.ts';
import type { TenantPortalStatus } from './portal.ts';

/** Pas de prélèvement pendant la bêta : il demande un RIB, et aucune donnée bancaire n'est collectée. */
export const BETA_PAYMENT_METHODS = ['CHECK', 'CASH', 'TRANSFER'] as const;
export const APPLICATION_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
] as const;
/** Une demande sans décision expire au bout de 7 jours (modèle de données, règle 10). */
export const APPLICATION_TTL_DAYS = 7;

const name = z.string().trim().min(1).max(100);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 .()-]{6,20}$/, { error: 'Numéro de téléphone invalide.' });

const contact = {
  firstName: name,
  lastName: name,
  phone: phone.nullable(),
  address: z.string().trim().min(1).max(300).nullable(),
  paymentPreference: z.enum(BETA_PAYMENT_METHODS),
  isProfessional: z.boolean(),
};

export const tenantCreateSchema = z
  .object({
    ...contact,
    email: emailSchema,
    phone: contact.phone.optional(),
    address: contact.address.optional(),
    paymentPreference: contact.paymentPreference.default('TRANSFER'),
    isProfessional: contact.isProfessional.default(false),
  })
  .strict();
export type TenantCreateInput = z.input<typeof tenantCreateSchema>;

export const tenantUpdateSchema = z
  .object({ ...contact, email: emailSchema })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type TenantUpdateInput = z.input<typeof tenantUpdateSchema>;

/** Demande depuis la page publique : l'adresse email est celle du compte connecté. */
export const applicationCreateSchema = z
  .object({
    unitId: z.uuid(),
    firstName: name,
    lastName: name,
    phone,
    address: contact.address.optional(),
    paymentPreference: contact.paymentPreference,
    isProfessional: contact.isProfessional.default(false),
    message: z.string().trim().max(1000).nullable().optional(),
    /** Date d'entrée souhaitée (AAAA-MM-JJ) ; l'API refuse une date passée. */
    desiredStartDate: z.iso.date({ error: 'Date invalide (AAAA-MM-JJ).' }).nullable().optional(),
    /** « Meubles et cartons » : ce que le candidat compte y ranger. */
    usage: z.string().trim().max(200).nullable().optional(),
  })
  .strict();
export type ApplicationCreateInput = z.input<typeof applicationCreateSchema>;

export const applicationListQuerySchema = z
  .object({ status: z.enum(APPLICATION_STATUSES).optional() })
  .strict();

// ─── Réponses de l'API ───────────────────────────────────────────────────────

export type PaymentPreference = (typeof BETA_PAYMENT_METHODS)[number];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type Tenant = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  address: string | null;
  paymentPreference: PaymentPreference;
  isProfessional: boolean;
  hasAccount: boolean;
  createdAt: string;
};

export type TenantListItem = Tenant & { activeLeases: number };

export type TenantDetail = Tenant & {
  /** Accès au portail locataire (W11). */
  portal: TenantPortalStatus;
  portalInvitedAt: string | null;
  leases: {
    id: string;
    status: 'DRAFT' | 'ACTIVE' | 'ENDED';
    startDate: string;
    endDate: string | null;
    monthlyRentCents: number;
    paymentReference: string;
    unit: { id: string; reference: string; site: { id: string; name: string } };
  }[];
  payments: (Payment & { leaseId: string })[];
  applications: {
    id: string;
    status: ApplicationStatus;
    mode: 'REQUEST' | 'DIRECT';
    createdAt: string;
    unit: { id: string; reference: string };
  }[];
};

export type Application = {
  id: string;
  status: ApplicationStatus;
  mode: 'REQUEST' | 'DIRECT';
  message: string | null;
  /** Date d'entrée souhaitée (AAAA-MM-JJ), ou null. */
  desiredStartDate: string | null;
  usage: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** Date d'expiration d'une demande en attente, sinon null. */
  expiresAt: string | null;
  unitId: string;
  unit: {
    id: string;
    reference: string;
    monthlyRentCents: number;
    depositCents: number;
    site: { id: string; name: string; publicSlug: string };
  };
  tenant: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    isProfessional: boolean;
  };
};

export type ApplicationDetail = Application & {
  documents: {
    id: string;
    type: string;
    mimeType: string;
    sizeBytes: number;
    reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED';
    validUntil: string | null;
    createdAt: string;
  }[];
  /** Pièces redemandées au candidat, la plus récente d'abord. */
  documentRequests: CandidateDocumentRequest[];
  /** Pièces demandées par le site, la pièce d'identité en tête. */
  askedDocuments: DocumentRequirement[];
};

/** Réponse à une demande déposée depuis la page publique. */
export type ApplicationCreated = {
  id: string;
  status: ApplicationStatus;
  mode: 'REQUEST' | 'DIRECT';
  createdAt: string;
  desiredStartDate: string | null;
  usage: string | null;
  expiresAt: string;
  unit: { id: string; reference: string };
  site: { name: string; publicSlug: string };
};

/** Une demande vue par le candidat (`GET /me/applications`), pour son espace. */
export type CandidateApplication = {
  id: string;
  status: ApplicationStatus;
  mode: 'REQUEST' | 'DIRECT';
  desiredStartDate: string | null;
  usage: string | null;
  createdAt: string;
  decidedAt: string | null;
  expiresAt: string | null;
  paymentPreference: PaymentPreference;
  tenant: { firstName: string; lastName: string };
  unit: {
    id: string;
    reference: string;
    areaM2: number | null;
    monthlyRentCents: number;
    depositCents: number;
    site: { name: string; address: string; publicSlug: string };
  };
  company: {
    name: string;
    contact: { name: string; email: string } | null;
    /** IBAN et BIC, pour un virement, une fois le bail créé. */
    bank: { iban: string; bic: string | null } | null;
  };
  /** Pièces demandées par le site, déposées et redemandées. */
  documents: {
    asked: DocumentRequirement[];
    /** Date de l'accord « documents transmis au propriétaire », au premier dépôt. */
    consentAt: string | null;
    items: CandidateDocument[];
    requests: CandidateDocumentRequest[];
  };
  /** Bail brouillon puis actif, une fois la demande acceptée. */
  lease: {
    id: string;
    status: 'DRAFT' | 'ACTIVE' | 'ENDED';
    startDate: string;
    monthlyRentCents: number;
    depositCents: number;
    paymentDay: number;
    paymentReference: string;
    signatureMode: 'SIMULATED' | 'PAPER' | 'ELECTRONIC';
    signedAt: string | null;
    firstPaymentReceived: boolean;
    /** Code d'accès du box, une fois le bail actif et un premier paiement reçu. */
    accessCode: string | null;
  } | null;
};
