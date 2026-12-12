'use client';

import { THEME_CHOICES, type ThemeChoice, useTheme } from '@/lib/theme';
import { cn } from 'cn';

const OPTIONS: Record<ThemeChoice, { label: string; hint: string }> = {
  light: { label: 'Clair', hint: 'Fond clair, idéal en journée' },
  dark: { label: 'Sombre', hint: 'Fond foncé, plus doux le soir' },
  system: { label: 'Automatique', hint: 'Suit le réglage de votre appareil' },
};

/**
 * Couleurs des aperçus : toujours celles du thème montré, quel que soit le thème affiché.
 * Reprises de globals.css (fond, carte, filet, texte, action).
 */
const PALETTES = {
  light: { page: '#f6f3ee', card: '#ffffff', line: '#e4e7eb', text: '#0f1b2d', action: '#1f5f6b' },
  dark: { page: '#0d1219', card: '#151c26', line: '#253040', text: '#e8ecf1', action: '#2f7f8c' },
};

/** Écran miniature : menu à gauche, titre, une carte d'action et deux cartes. */
function Preview({ palette }: { palette: (typeof PALETTES)['light'] }) {
  const { page, card, line, text, action } = palette;
  return (
    <div className="flex h-full gap-1.5 p-2" style={{ background: page }}>
      <div className="flex w-1/4 flex-col gap-1 rounded-sm p-1.5" style={{ background: card }}>
        <span className="h-1 w-3/4 rounded-full" style={{ background: text }} />
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-0.5 w-2/3 rounded-full" style={{ background: line }} />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <span className="h-1 w-1/2 rounded-full" style={{ background: text }} />
        <div className="flex flex-1 gap-1.5">
          <span className="flex-1 rounded-sm" style={{ background: action }} />
          <span className="flex-1 rounded-sm" style={{ background: card }} />
          <span className="flex-1 rounded-sm" style={{ background: card }} />
        </div>
        <span className="h-1/3 rounded-sm" style={{ background: card }} />
      </div>
    </div>
  );
}

/** « Apparence » (maquette « Web / Navigation / 04 – Paramètres ») : clair, sombre, automatique. */
export function AppearanceCard({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className={cn('flex min-w-0 flex-col', className)}>
      <legend className="text-[17px] font-semibold">Apparence</legend>
      <p className="mt-1 mb-4 text-[13px] text-muted-foreground">
        Choisissez le thème de Loumybox. Le réglage s’applique sur cet appareil.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {THEME_CHOICES.map((choice) => {
          const selected = theme === choice;
          return (
            <label
              key={choice}
              className={cn(
                'flex cursor-pointer flex-col gap-3 rounded-xl border p-2 transition-colors',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                selected ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/30',
              )}
            >
              <div className="h-20 overflow-hidden rounded-md border" aria-hidden>
                {choice === 'system' ? (
                  <div className="grid h-full grid-cols-2">
                    <Preview palette={PALETTES.light} />
                    <Preview palette={PALETTES.dark} />
                  </div>
                ) : (
                  <Preview palette={PALETTES[choice]} />
                )}
              </div>
              <span className="flex items-start gap-2.5 px-1 pb-1">
                <input
                  type="radio"
                  name="theme"
                  value={choice}
                  checked={selected}
                  onChange={() => setTheme(choice)}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span className="flex flex-col">
                  <span className="text-[14px] leading-5 font-semibold">
                    {OPTIONS[choice].label}
                  </span>
                  <span className="text-[12px] leading-4 text-muted-foreground">
                    {OPTIONS[choice].hint}
                  </span>
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
