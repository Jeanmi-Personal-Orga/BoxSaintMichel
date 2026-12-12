import type { PublicSite, PublicUnit, RentalMode, SiteAmenity } from '@loumybox/shared';
import {
  accessText,
  APPLICATION_TTL_DAYS,
  LEASE_NOTICE,
  SITE_AMENITY_LABELS,
} from '@loumybox/shared';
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

/** Un atout du site, sous sa photo (maquette « Web / E / 01 ») : son icône et son texte. */
export type Highlight = { icon: 'access' | SiteAmenity | 'visits' | 'notice'; text: string };

/**
 * « Accès 7j/7, de 7h à 21h · Portail à code individuel · Visites sur rendez-vous · Sans
 * engagement, préavis d'un mois » : seulement ce que le propriétaire a renseigné.
 */
export function siteHighlights(site: Pick<PublicSite, 'access' | 'amenities' | 'visits'>) {
  const list: Highlight[] = [];
  if (site.access) list.push({ icon: 'access', text: accessText(site.access) });
  for (const a of site.amenities) list.push({ icon: a, text: SITE_AMENITY_LABELS[a] });
  if (site.visits) list.push({ icon: 'visits', text: 'Visites sur rendez-vous' });
  list.push({ icon: 'notice', text: `Sans engagement, préavis d’${LEASE_NOTICE.toLowerCase()}` });
  return list;
}
