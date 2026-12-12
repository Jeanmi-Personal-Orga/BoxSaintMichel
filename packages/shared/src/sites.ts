import type { DocumentRequirement } from './documents.ts';
import { z } from 'zod';

export const RENTAL_MODES = ['REQUEST', 'DIRECT'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);

// ─── Présentation du site (W19) : horaires d'accès et équipements ───────────

export const SITE_ACCESS_DAYS = ['EVERY_DAY', 'MON_SAT', 'MON_FRI'] as const;
export type SiteAccessDays = (typeof SITE_ACCESS_DAYS)[number];
/** « Accès 7j/7, de 7h à 21h » (maquette « Web / E / 01 »). */
export const SITE_ACCESS_DAYS_LABELS: Record<SiteAccessDays, string> = {
  EVERY_DAY: '7j/7',
  MON_SAT: 'du lundi au samedi',
  MON_FRI: 'du lundi au vendredi',
};

export const SITE_AMENITIES = [
  'CODE_GATE',
  'VIDEO_SURVEILLANCE',
  'LIGHTING',
  'VEHICLE_ACCESS',
  'TROLLEYS',
  'POWER_OUTLET',
] as const;
export type SiteAmenity = (typeof SITE_AMENITIES)[number];
export const SITE_AMENITY_LABELS: Record<SiteAmenity, string> = {
  CODE_GATE: 'Portail à code individuel',
  VIDEO_SURVEILLANCE: 'Vidéosurveillance',
  LIGHTING: 'Allées éclairées',
  VEHICLE_ACCESS: 'Accès en voiture jusqu’au box',
  TROLLEYS: 'Chariots à disposition',
  POWER_OUTLET: 'Prise électrique dans le box',
};

export type SiteAccess = {
  days: SiteAccessDays;
  /** « 07:00 » ; null avec `closesAt` : 24 h sur 24. */
  opensAt: string | null;
  closesAt: string | null;
};

/** « 7h », « 7h30 ». */
const hour = (time: string) => {
  const [h, m] = time.split(':');
  return `${Number(h)}h${m === '00' ? '' : m}`;
};

/** « Accès 7j/7, de 7h à 21h », « Accès du lundi au samedi, 24h/24 ». */
export function accessText(access: SiteAccess) {
  const days = SITE_ACCESS_DAYS_LABELS[access.days];
  const hours =
    access.opensAt && access.closesAt
      ? `de ${hour(access.opensAt)} à ${hour(access.closesAt)}`
      : '24h/24';
  return `Accès ${days}, ${hours}`;
}

/** Format court de la carte du code d'accès : « 7j/7 · 6h – 22h » (maquette « C / 09 »). */
export function accessShortText(access: SiteAccess) {
  const days =
    access.days === 'EVERY_DAY' ? '7j/7' : access.days === 'MON_SAT' ? 'Lun – sam' : 'Lun – ven';
  const hours =
    access.opensAt && access.closesAt
      ? `${hour(access.opensAt)} – ${hour(access.closesAt)}`
      : '24h/24';
  return `${days} · ${hours}`;
}

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Heure invalide (HH:MM).' })
  .nullable();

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
    /** Jours d'accès ; null : pas d'horaires affichés. */
    accessDays: z.enum(SITE_ACCESS_DAYS, { error: 'Jours d’accès inconnus.' }).nullable(),
    accessOpensAt: time,
    accessClosesAt: time,
    amenities: z
      .array(z.enum(SITE_AMENITIES, { error: 'Équipement inconnu.' }))
      .max(SITE_AMENITIES.length)
      .transform((list) => [...new Set(list)]),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' })
  .superRefine((v, ctx) => {
    if (v.accessOpensAt === undefined && v.accessClosesAt === undefined) return;
    if (Boolean(v.accessOpensAt) !== Boolean(v.accessClosesAt)) {
      ctx.addIssue({
        code: 'custom',
        path: [v.accessOpensAt ? 'accessClosesAt' : 'accessOpensAt'],
        message: 'Indiquez l’ouverture et la fermeture, ou aucune des deux (accès 24h/24).',
      });
    } else if (v.accessOpensAt && v.accessClosesAt && v.accessOpensAt >= v.accessClosesAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['accessClosesAt'],
        message: 'La fermeture doit venir après l’ouverture.',
      });
    }
  });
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
  accessDays: SiteAccessDays | null;
  accessOpensAt: string | null;
  accessClosesAt: string | null;
  amenities: SiteAmenity[];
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
  /** Photo du site, servie par l'API (W19) ; null sans photo. */
  photoUrl: string | null;
  /** Horaires d'accès ; null s'ils ne sont pas renseignés. */
  access: SiteAccess | null;
  amenities: SiteAmenity[];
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
