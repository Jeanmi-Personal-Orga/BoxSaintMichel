import type { PublicUnit, RentalMode } from '@loumybox/shared';
import { APPLICATION_TTL_DAYS } from '@loumybox/shared';
import { formatCents } from './format';

/** « De 45 à 140 € par mois » ; « 65 € par mois » pour un seul prix ; null sans box. */
export function priceRange(units: Pick<PublicUnit, 'monthlyRentCents'>[]) {
  if (units.length === 0) return null;
  const prices = units.map((u) => u.monthlyRentCents);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max
    ? `${formatCents(min)} par mois`
    : `De ${formatCents(min).replace(/\s?€$/, '')} à ${formatCents(max)} par mois`;
}

const m2 = (n: number) => String(n).replace('.', ',');

/** « Des box de 3 à 15 m² » ; « Des box de 5 m² » ; « Des box » sans surface connue. */
export function areaTitle(units: Pick<PublicUnit, 'areaM2'>[]) {
  const areas = units.map((u) => u.areaM2).filter((a): a is number => a !== null);
  if (areas.length === 0) return 'Des box';
  const min = Math.min(...areas);
  const max = Math.max(...areas);
  return min === max ? `Des box de ${m2(min)} m²` : `Des box de ${m2(min)} à ${m2(max)} m²`;
}

export const areaLabel = (areaM2: number | null) => (areaM2 === null ? null : `${m2(areaM2)} m²`);

/** Textes qui changent avec le mode de location du site. */
export function modeTexts(mode: RentalMode, companyName: string) {
  return mode === 'DIRECT'
    ? {
        badge: 'Location directe',
        action: 'Louer ce box',
        detail: 'Réservé dès l’envoi',
        note: `Rien à payer aujourd’hui : le box vous est réservé dès l’envoi, ${companyName} vous contacte pour la suite.`,
      }
    : {
        badge: 'Réservation sur demande',
        action: 'Demander ce box',
        detail: `Sur demande, réponse sous ${APPLICATION_TTL_DAYS} jours`,
        note: `Rien à payer aujourd’hui : ${companyName} doit d’abord accepter votre demande. Réponse sous ${APPLICATION_TTL_DAYS} jours.`,
      };
}

/** Loyer + dépôt : ce qui sera à régler à l'entrée. */
export const dueAtStart = (u: Pick<PublicUnit, 'monthlyRentCents' | 'depositCents'>) =>
  u.monthlyRentCents + u.depositCents;

/** Retour après connexion depuis le tunnel : seulement une page publique de ce site. */
export const requestPath = (slug: string, unitId: string, step?: number) =>
  `/sites/${slug}/demande?box=${unitId}${step ? `&etape=${step}` : ''}`;
