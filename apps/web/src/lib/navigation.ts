/**
 * Adresse de retour après connexion ou création de compte : une page de l'espace, une
 * invitation à accepter ou une demande de box en cours, jamais un autre site.
 */
export function safeNext(value: string | null, fallback = '/gestion') {
  if (!value || value.startsWith('//')) return fallback;
  if (
    ['/gestion', '/espace', '/invitations/', '/invitation-locataire/', '/sites/'].some((p) =>
      value.startsWith(p),
    )
  )
    return value;
  return fallback;
}

/** Rubriques du menu de l'espace de gestion (après `/gestion/<société>`). */
export const SECTIONS = [
  '',
  '/sites',
  '/locataires',
  '/demandes',
  '/paiements',
  '/documents',
] as const;
/** Pages de chaque société hors du menu : on les garde en changeant de société. */
const OTHER_PAGES = ['/compte', '/societes'] as const;
export type Section = (typeof SECTIONS)[number] | (typeof OTHER_PAGES)[number];

/** Pages rangées sous une rubrique sans en porter le nom : la fiche d'un box est dans « Sites et box ». */
const PARENT: Record<string, Section> = { box: '/sites' };

/**
 * Rubrique du menu d'une adresse de l'espace, pour l'allumer dans le menu et pour changer de
 * société en restant dans la même rubrique (jamais sur la fiche d'un objet de l'autre société).
 * `/gestion/<id>/box/<box>` → `/sites` ; une adresse inconnue → `` (accueil).
 */
export function sectionOf(pathname: string): Section {
  const segment = pathname.split('/')[3] ?? '';
  if (segment in PARENT) return PARENT[segment]!;
  const section = `/${segment}` as Section;
  return [...SECTIONS, ...OTHER_PAGES].includes(section) ? section : '';
}
