import type { OnboardingStep } from '@loumybox/shared';

/**
 * Étape où reprendre la prise en main, d'après ce qui existe déjà : un site, puis des box,
 * puis les associés (étape facultative, close quand le propriétaire la termine ou la passe).
 * La société existe forcément : l'étape « société » est gérée par le site web.
 */
export function onboardingStep({
  sites,
  units,
  onboardedAt,
}: {
  sites: number;
  units: number;
  onboardedAt: Date | null;
}): OnboardingStep {
  if (onboardedAt) return 'DONE';
  if (sites === 0) return 'SITE';
  if (units === 0) return 'UNITS';
  return 'PARTNERS';
}
