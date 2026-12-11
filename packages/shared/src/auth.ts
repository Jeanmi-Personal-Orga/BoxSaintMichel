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
  companies: MeCompany[];
  isTenant: boolean;
};
