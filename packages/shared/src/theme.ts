/**
 * Tokens de la charte graphique, source unique pour le mobile (NativeWind) et le web.
 * Noms des statuts repris du Figma (`status/libre`, `status/…-soft`).
 */
export const colors = {
  /** Texte principal : titres, texte courant, navigation. */
  foreground: '#0F1B2D',
  /** Texte secondaire : légendes, libellés, dates. */
  muted: '#5B6676',
  /** Seule couleur d'action : boutons principaux, liens, sélection. */
  primary: '#1F5F6B',
  primaryForeground: '#FFFFFF',
  /** Touche chaude : bandeaux, fonds de sections, badges discrets. */
  sand: '#E8DCCB',
  /** Fond de page. */
  background: '#F3F5F7',
  /** Cartes, tableaux, formulaires. */
  card: '#FFFFFF',
  /** Filets : bordures de cartes, séparateurs. */
  border: '#E4E7EB',
  status: {
    libre: '#7A9A82',
    occupe: '#8A94A3',
    attente: '#C9A45C',
    impaye: '#B5654F',
  },
} as const;

/** Fond teinté d'un statut (10 %), pour les badges et le plan d'un site. */
export const statusSoft = (hex: string) => `${hex}1A`;

/** Grille de 8 px (charte graphique). */
export const spacing = [8, 16, 24, 32, 48, 64] as const;

/** Coins : 6 px pour boutons et champs, 8 px pour les cartes, 16 px pour le panneau du bas. */
export const radius = { control: 6, card: 8, sheet: 16 } as const;
