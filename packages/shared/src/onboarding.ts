import type { RentalMode } from './sites.ts';
import type { CompanyRole } from './constants.ts';

/**
 * Prise en main d'une société (W7). Quatre étapes : la société (créée par `POST /companies`),
 * le premier site, les box, les associés.
 */
export const ONBOARDING_STEPS = ['SITE', 'UNITS', 'PARTNERS', 'DONE'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type Onboarding = {
  /** Étape où reprendre. */
  step: OnboardingStep;
  completedAt: string | null;
  company: { id: string; name: string; legalForm: string; siret: string | null };
  /** Premier site créé. */
  site: { id: string; name: string; address: string; rentalMode: RentalMode } | null;
  unitCount: number;
  /** Invitations en attente. */
  invitations: { id: string; email: string; role: CompanyRole; expiresAt: string }[];
};
