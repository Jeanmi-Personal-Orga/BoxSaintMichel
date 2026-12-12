import { z } from 'zod';
import type { CompanyRole } from './constants.ts';

/** Email normalisé : espaces retirés, minuscules. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Adresse email invalide.' }));

/** Règle du mot de passe (maquettes, tâche V1) : 8 caractères au moins, dont un chiffre. */
export const passwordSchema = z
  .string()
  .min(8, { error: 'Le mot de passe doit contenir au moins 8 caractères.' })
  .max(128, { error: 'Le mot de passe doit contenir au plus 128 caractères.' })
  .regex(/\d/, { error: 'Le mot de passe doit contenir au moins un chiffre.' });

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  acceptTerms: z.literal(true, { error: "Les conditions d'utilisation doivent être acceptées." }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  // Pas de règle ici : un ancien mot de passe doit rester utilisable pour se connecter.
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const passwordForgotSchema = z.object({ email: emailSchema });
export type PasswordForgotInput = z.infer<typeof passwordForgotSchema>;

export const passwordResetSchema = z.object({
  token: z.string().min(1).max(200),
  password: passwordSchema,
});
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(1).max(200) });
export type RefreshInput = z.infer<typeof refreshSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  /** Durée de validité du jeton d'accès, en secondes. */
  expiresIn: z.number().int(),
  refreshToken: z.string(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, { error: `Indiquez votre ${label}.` })
    .max(100, { error: `Votre ${label} doit contenir au plus 100 caractères.` });

/** Profil de l'utilisateur (`PATCH /me`) : nom et téléphone. L'email ne change pas ici. */
export const profileSchema = z
  .object({
    firstName: name('prénom'),
    lastName: name('nom'),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 .()-]{6,20}$/, { error: 'Numéro de téléphone invalide.' })
      .nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type ProfileInput = z.input<typeof profileSchema>;

/**
 * Changement du mot de passe (`POST /me/password`) : le mot de passe actuel est exigé. Toutes
 * les sessions sont fermées et la réponse en ouvre une nouvelle.
 */
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, { error: 'Indiquez votre mot de passe actuel.' }).max(128),
    newPassword: passwordSchema,
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    error: 'Choisissez un mot de passe différent de l’actuel.',
  });
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

/**
 * Nouvelle adresse email (`POST /me/email`, W20), avec le mot de passe actuel. Elle ne remplace
 * l'ancienne qu'une fois le lien envoyé à la nouvelle ouvert (`POST /auth/email/confirm`).
 */
export const emailChangeSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1, { error: 'Indiquez votre mot de passe actuel.' }).max(128),
});
export type EmailChangeInput = z.input<typeof emailChangeSchema>;

export const emailConfirmSchema = z.object({ token: z.string().min(1).max(200) });
export type EmailConfirmInput = z.infer<typeof emailConfirmSchema>;

/** Durée du lien de confirmation d'une nouvelle adresse email (W20). */
export const EMAIL_CHANGE_TTL_HOURS = 24;
/** Durée du lien qui annule un changement d'adresse, envoyé à l'ancienne (W20). */
export const EMAIL_REVERT_TTL_DAYS = 7;

/** Réponse de `POST /auth/email/confirm`. */
export type EmailConfirmResult = {
  email: string;
  /** Lien d'annulation : l'ancienne adresse est remise et toutes les sessions sont fermées. */
  reverted: boolean;
};

/** Réponse de `GET /me` : profil et sociétés, avec le rôle dans chacune. */
export type MeCompany = {
  id: string;
  name: string;
  role: CompanyRole;
  /** Fin de la prise en main (W7) ; null tant qu'elle n'est pas terminée. */
  onboardedAt: string | null;
};
export type Me = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  /** Nouvelle adresse demandée, en attente de confirmation (W20) ; null sinon. */
  pendingEmail: string | null;
  companies: MeCompany[];
  isTenant: boolean;
};
