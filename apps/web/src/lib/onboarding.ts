import type { MeCompany, Onboarding, UnitImportPreview } from '@loumybox/shared';

/** Les quatre étapes de la prise en main, dans l'ordre (le compte est créé avant). */
export const ONBOARDING_VIEWS = ['COMPANY', 'SITE', 'UNITS', 'PARTNERS'] as const;
export type OnboardingView = (typeof ONBOARDING_VIEWS)[number];

export const VIEW_TITLES: Record<OnboardingView, string> = {
  COMPANY: 'Votre société',
  SITE: 'Votre premier site',
  UNITS: 'Vos box',
  PARTNERS: 'Vos associés',
};

/** Étape où reprendre : la société d'abord, puis celle que donne l'API. */
export function resumeView(state: Onboarding | null): OnboardingView | 'DONE' {
  if (!state) return 'COMPANY';
  return state.step;
}

/** Une étape est faite quand l'étape où reprendre est plus loin. */
export function isDone(view: OnboardingView, resume: OnboardingView | 'DONE') {
  if (resume === 'DONE') return true;
  return ONBOARDING_VIEWS.indexOf(view) < ONBOARDING_VIEWS.indexOf(resume);
}

/** « Étape 3 sur 4 · Vos box » */
export const stepLabel = (view: OnboardingView) =>
  `Étape ${ONBOARDING_VIEWS.indexOf(view) + 1} sur ${ONBOARDING_VIEWS.length} · ${VIEW_TITLES[view]}`;

const RENTAL_MODE_SHORT = { REQUEST: 'sur demande', DIRECT: 'location directe' } as const;

/** Ligne sous chaque étape, dans la colonne de gauche : ce qui est fait, ou ce qui est attendu. */
export function stepSummary(view: OnboardingView, state: Onboarding | null): string {
  switch (view) {
    case 'COMPANY':
      return state ? `${state.company.name} · ${state.company.legalForm}` : 'Nom, forme, SIRET';
    case 'SITE':
      return state?.site
        ? `${state.site.name} · ${RENTAL_MODE_SHORT[state.site.rentalMode]}`
        : 'Nom, adresse, mode de location';
    case 'UNITS':
      return state && state.unitCount > 0
        ? `${state.unitCount} box`
        : 'Import Excel ou saisie à la main';
    case 'PARTNERS': {
      const n = state?.invitations.length ?? 0;
      if (n > 0) return `${n} invitation${n > 1 ? 's' : ''} envoyée${n > 1 ? 's' : ''}`;
      return 'Facultatif · à faire plus tard si vous voulez';
    }
  }
}

/**
 * Société à reprendre quand l'adresse n'en donne pas : la première dont l'utilisateur est
 * propriétaire et dont la prise en main n'est pas terminée.
 */
export const unfinishedCompany = (companies: MeCompany[]) =>
  companies.find((c) => c.role === 'OWNER' && !c.onboardedAt) ?? null;

/** « 13 lignes · 3 colonnes reconnues : référence, surface, loyer » */
export function previewSummary(preview: UnitImportPreview) {
  const lines = preview.units.length + preview.errors.length;
  const cols = preview.columns.length;
  return (
    `${lines} ligne${lines > 1 ? 's' : ''} · ${cols} colonne${cols > 1 ? 's' : ''} ` +
    `reconnue${cols > 1 ? 's' : ''} : ${preview.columns.map((c) => c.toLowerCase()).join(', ')}`
  );
}

/** « Importer les 13 box », « Importer le box » */
export const importLabel = (count: number) =>
  count === 1 ? 'Importer le box' : `Importer les ${count} box`;
