import { emailSchema } from '@loumybox/shared';

export type LoginErrors = { email?: string; password?: string };

/** Vérifications avant l'envoi, avec les textes de la charte éditoriale. */
export function validateLogin(email: string, password: string): LoginErrors {
  const errors: LoginErrors = {};
  if (!email.trim()) errors.email = 'Indiquez votre adresse email.';
  else if (!emailSchema.safeParse(email).success) {
    errors.email = 'Cette adresse email semble incomplète. Vérifiez-la.';
  }
  if (!password) errors.password = 'Indiquez votre mot de passe.';
  return errors;
}
