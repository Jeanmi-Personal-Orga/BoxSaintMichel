import { describe, expect, it } from 'vitest';
import { slugify, uniqueSlug } from './slug.ts';

describe('adresse publique d’un site', () => {
  it.each([
    ['Les Box du Moulin', 'les-box-du-moulin'],
    ['Box Saint-Michel', 'box-saint-michel'],
    ["  L'Été à Sète ! ", 'l-ete-a-sete'],
    ['***', 'site'],
  ])('%s → %s', (name, slug) => expect(slugify(name)).toBe(slug));

  it('ajoute un numéro si l’adresse est prise', async () => {
    const taken = new Set(['box-saint-michel', 'box-saint-michel-2']);
    expect(await uniqueSlug('Box Saint-Michel', async (s) => taken.has(s))).toBe(
      'box-saint-michel-3',
    );
  });
});
