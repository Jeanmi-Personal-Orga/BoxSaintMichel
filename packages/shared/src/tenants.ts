import { z } from 'zod';
import { emailSchema } from './auth.ts';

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
  })
  .strict();
export type ApplicationCreateInput = z.input<typeof applicationCreateSchema>;

export const applicationListQuerySchema = z
  .object({ status: z.enum(APPLICATION_STATUSES).optional() })
  .strict();
