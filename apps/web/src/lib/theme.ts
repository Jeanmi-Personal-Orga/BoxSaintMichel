'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Thème du site (maquette « Web / Navigation / 04 – Paramètres », carte « Apparence ») : clair,
 * sombre ou automatique (suit le réglage de l'appareil). Le choix est gardé dans ce navigateur
 * seulement : « le réglage s'applique sur cet appareil ».
 */
export type ThemeChoice = 'light' | 'dark' | 'system';
export const THEME_CHOICES: ThemeChoice[] = ['light', 'dark', 'system'];

export const THEME_STORAGE_KEY = 'loumybox-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const CHANGE_EVENT = 'loumybox-theme-change';

const isChoice = (value: unknown): value is ThemeChoice =>
  value === 'light' || value === 'dark' || value === 'system';

export function readTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isChoice(stored) ? stored : 'light';
  } catch {
    return 'light';
  }
}

/** Le thème réellement affiché : « automatique » devient clair ou sombre selon l'appareil. */
export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): 'light' | 'dark' {
  return choice === 'system' ? (prefersDark ? 'dark' : 'light') : choice;
}

/** Pose la classe `dark` sur la page, et le `color-scheme` des champs et barres de défilement. */
export function applyTheme(choice: ThemeChoice) {
  const resolved = resolveTheme(choice, window.matchMedia(DARK_QUERY).matches);
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  const sync = () => {
    applyTheme(readTheme());
    onChange();
  };
  // Autre onglet, réglage de l'appareil (pour « automatique »), ou choix fait sur cette page.
  window.addEventListener('storage', sync);
  window.addEventListener(CHANGE_EVENT, sync);
  media.addEventListener('change', sync);
  return () => {
    window.removeEventListener('storage', sync);
    window.removeEventListener(CHANGE_EVENT, sync);
    media.removeEventListener('change', sync);
  };
}

/** Le choix en cours et sa mise à jour. Rendu côté serveur : clair, corrigé au chargement. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as const);
  const setTheme = useCallback((choice: ThemeChoice) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, choice);
    } catch {
      // Stockage refusé (navigation privée stricte) : le thème vaut pour cette page seulement.
    }
    applyTheme(choice);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { theme, setTheme };
}

/**
 * Script lancé avant l'affichage, dans le `<head>` : la page s'ouvre directement dans le bon
 * thème, sans flash clair. Il reprend `applyTheme`, sans dépendre du reste du site.
 */
export const themeScript = `(function(){try{var c=localStorage.getItem('${THEME_STORAGE_KEY}');var d=c==='dark'||(c==='system'&&matchMedia('${DARK_QUERY}').matches);var r=document.documentElement;if(d)r.classList.add('dark');r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;
