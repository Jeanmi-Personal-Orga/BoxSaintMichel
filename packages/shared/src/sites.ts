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
