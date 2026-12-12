import { describe, expect, it } from 'vitest';
import { resolveTheme, themeScript } from './theme';

/** Lance le script d'avant affichage avec un choix enregistré et un réglage d'appareil. */
function runScript(stored: string | null, prefersDark: boolean) {
  const classes = new Set<string>();
  const root = {
    classList: { add: (c: string) => classes.add(c) },
    style: { colorScheme: '' },
  };
  new Function('localStorage', 'matchMedia', 'document', themeScript)(
    { getItem: () => stored },
    () => ({ matches: prefersDark }),
    { documentElement: root },
  );
  return { dark: classes.has('dark'), colorScheme: root.style.colorScheme };
}

describe('thème', () => {
  it('« automatique » suit l’appareil ; clair et sombre s’imposent', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('le script d’avant affichage applique le même choix, clair par défaut', () => {
    expect(runScript(null, true)).toEqual({ dark: false, colorScheme: 'light' });
    expect(runScript('dark', false)).toEqual({ dark: true, colorScheme: 'dark' });
    expect(runScript('system', true)).toEqual({ dark: true, colorScheme: 'dark' });
    expect(runScript('system', false)).toEqual({ dark: false, colorScheme: 'light' });
    expect(runScript('n’importe quoi', true)).toEqual({ dark: false, colorScheme: 'light' });
  });
});
