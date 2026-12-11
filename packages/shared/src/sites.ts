import type { DocumentRequirement } from './documents.ts';
import { z } from 'zod';

export const RENTAL_MODES = ['REQUEST', 'DIRECT'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);

export const siteCreateSchema = z
  .object({
    name: text(120),
    address: text(300),
    rentalMode: z.enum(RENTAL_MODES).default('REQUEST'),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();
export type SiteCreateInput = z.input<typeof siteCreateSchema>;

export const siteUpdateSchema = z
  .object({
    name: text(120),
    address: text(300),
    rentalMode: z.enum(RENTAL_MODES),
    description: z.string().trim().max(2000).nullable(),
    /** Publication de la page publique du site. */
    isPublic: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type SiteUpdateInput = z.input<typeof siteUpdateSchema>;

/** Montant en centimes : entier positif ou nul, 100 000 € au plus. */
const cents = z.number().int().min(0).max(10_000_000);
const planPosition = z.number().int().min(0).max(1000).nullable();

export const unitCreateSchema = z
  .object({
    /** Référence telle que saisie par le propriétaire (charte éditoriale), ex. A07. */
    reference: text(20),
    areaM2: z.number().positive().max(9999.99).nullable().optional(),
    monthlyRentCents: cents,
    depositCents: cents.default(0),
    planX: planPosition.optional(),
    planY: planPosition.optional(),
  })
  .strict();
export type UnitCreateInput = z.input<typeof unitCreateSchema>;

/** Le statut d'un box ne se modifie pas : il se déduit des demandes et des baux (modèle de données). */
export const unitUpdateSchema = z
  .object({
    reference: text(20),
    areaM2: z.number().positive().max(9999.99).nullable(),
    monthlyRentCents: cents,
    depositCents: cents,
    planX: planPosition,
    planY: planPosition,
    /** Code d'accès au box, stocké chiffré ; null pour l'effacer. */
    accessCode: z.string().trim().min(1).max(50).nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type UnitUpdateInput = z.input<typeof unitUpdateSchema>;

// ─── Réponses de l'API (dates au format ISO) ────────────────────────────────

export type RentalMode = (typeof RENTAL_MODES)[number];
export type UnitCounts = { FREE: number; PENDING: number; OCCUPIED: number; total: number };

export type Site = {
  id: string;
  companyId: string;
  name: string;
  address: string;
  rentalMode: RentalMode;
  publicSlug: string;
  isPublic: boolean;
  description: string | null;
  photoKey: string | null;
  createdAt: string;
  updatedAt: string;
  unitCounts: UnitCounts;
};

export type Unit = {
  id: string;
  siteId: string;
  reference: string;
  type: string;
  areaM2: number | null;
  monthlyRentCents: number;
  depositCents: number;
  status: 'FREE' | 'PENDING' | 'OCCUPIED';
  planX: number | null;
  planY: number | null;
  hasAccessCode: boolean;
};

export type LeaseSummary = {
  id: string;
  status: 'DRAFT' | 'ACTIVE' | 'ENDED';
  startDate: string;
  endDate: string | null;
  monthlyRentCents: number;
  paymentReference: string;
  tenant: { id: string; firstName: string; lastName: string };
};

export type UnitDetail = Unit & {
  site: { id: string; name: string };
  currentLease: LeaseSummary | null;
  pastLeases: LeaseSummary[];
  documents: { id: string; type: string; mimeType: string; sizeBytes: number; createdAt: string }[];
};

/** Liste paginée de l'API (la pagination n'est pas encore utilisée : `nextCursor` vaut null). */
export type Page<T> = { items: T[]; nextCursor: string | null };

export type UnitImportError = { line: number; reference?: string; message: string };

export type UnitImportResult = {
  created: Unit[];
  errors: UnitImportError[];
};

/** Aperçu d'un import (`?dryRun=1`) : rien n'est créé. */
export type UnitImportPreview = {
  /** Colonnes reconnues, dans l'ordre du fichier. */
  columns: string[];
  units: {
    line: number;
    reference: string;
    areaM2: number | null;
    monthlyRentCents: number;
    depositCents: number;
  }[];
  errors: UnitImportError[];
};

/** Page publique d'un site (`GET /public/sites/:publicSlug`). */
export type PublicSite = {
  name: string;
  address: string;
  description: string | null;
  rentalMode: RentalMode;
  publicSlug: string;
  companyName: string;
  /** Pièces demandées aux candidats ; la pièce d'identité en tête, toujours exigée. */
  documents: DocumentRequirement[];
  /** Le site propose des visites (« Demander une visite »). */
  visits: boolean;
};

/** Box libre d'une page publique : jamais le locataire ni le code d'accès. */
export type PublicUnit = {
  id: string;
  reference: string;
  type: string;
  areaM2: number | null;
  monthlyRentCents: number;
  depositCents: number;
  planX: number | null;
  planY: number | null;
};
