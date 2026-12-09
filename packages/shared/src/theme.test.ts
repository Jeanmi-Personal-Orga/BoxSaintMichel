import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { colors, statusSoft } from './theme.ts';

describe('tokens de la charte graphique', () => {
  it('reprennent toutes les couleurs de la charte, sans en inventer', () => {
    const charter = readFileSync(
      new URL('../../../docs/Loumybox — Charte graphique.md', import.meta.url),
      'utf8',
    );
    const inCharter = new Set(charter.match(/#[0-9A-F]{6}\b/gi)!.map((h) => h.toUpperCase()));
    const flat = [
      ...Object.values(colors).filter((c) => typeof c === 'string'),
      ...Object.values(colors.status),
    ];
    for (const hex of flat) expect(inCharter, hex).toContain(hex);
    expect(flat).toHaveLength(12);
  });

  it('donne le fond teinté à 10 % d’un statut', () => {
    expect(statusSoft(colors.status.libre)).toBe('#7A9A821A');
  });
});
