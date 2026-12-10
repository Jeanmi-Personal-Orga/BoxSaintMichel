import type { MeCompany } from '@loumybox/shared';

/**
 * Société active au lancement : celle choisie la dernière fois si l'utilisateur en est toujours
 * membre, sinon la première de la liste (triée par nom).
 */
export function pickCompany(companies: MeCompany[], savedId: string | null): MeCompany | null {
  return companies.find((company) => company.id === savedId) ?? companies[0] ?? null;
}
