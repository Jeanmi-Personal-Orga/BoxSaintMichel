import { z } from 'zod';
import { emailSchema } from './auth.ts';
import { COMPANY_ROLES, type CompanyRole } from './constants.ts';

export const companyRoleSchema = z.enum(COMPANY_ROLES);

/** SIRET : 14 chiffres, espaces ignorés. */
export const siretSchema = z
  .string()
  .transform((s) => s.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{14}$/, { error: 'Le SIRET doit contenir 14 chiffres.' }));

const name = z.string().trim().min(1).max(120);
const optionalText = z.string().trim().max(300).nullable();

export const companyCreateSchema = z.object({
  name,
  legalForm: z.string().trim().min(1).max(30).default('SCI'),
  siret: siretSchema.nullable().optional(),
  address: optionalText.optional(),
});
export type CompanyCreateInput = z.input<typeof companyCreateSchema>;

/**
 * Modification d'une société. Pas d'IBAN ni de BIC pendant la bêta : aucune donnée bancaire
 * n'est demandée dans l'application (documents légaux, décision « paiements en bêta »).
 */
export const companyUpdateSchema = z
  .object({
    name,
    legalForm: z.string().trim().min(1).max(30),
    siret: siretSchema.nullable(),
    address: optionalText,
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type CompanyUpdateInput = z.input<typeof companyUpdateSchema>;

export const memberUpdateSchema = z.object({ role: companyRoleSchema }).strict();

export const invitationCreateSchema = z.object({ email: emailSchema, role: companyRoleSchema });
export type InvitationCreateInput = z.input<typeof invitationCreateSchema>;

/** Libellés des rôles (charte éditoriale). */
export const COMPANY_ROLE_LABELS = {
  OWNER: 'propriétaire',
  MANAGER: 'gestionnaire',
  PARTNER: 'associé',
} as const satisfies Record<(typeof COMPANY_ROLES)[number], string>;

/**
 * Une société de la page « Sociétés » (`GET /me/companies`, maquette « Web / Navigation / 03 »,
 * W21) : son adresse email dédiée, son siège, ses sites et box, ses membres. Les invitations en
 * attente ne sont données qu'au propriétaire.
 */
export type CompanyOverview = {
  id: string;
  name: string;
  role: CompanyRole;
  inboundEmail: string | null;
  address: string | null;
  sites: { id: string; name: string }[];
  units: { total: number; occupied: number };
  /** Les autres membres (associés, gestionnaires, autres propriétaires). */
  members: { id: string; firstName: string; lastName: string; role: CompanyRole }[];
  invitations: { id: string; email: string; role: CompanyRole; expiresAt: string }[];
};
