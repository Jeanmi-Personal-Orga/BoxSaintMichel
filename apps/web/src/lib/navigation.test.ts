import { describe, expect, it } from 'vitest';
import { safeNext } from './navigation';

describe('retour après connexion', () => {
  it("garde une page de l'espace de gestion", () => {
    expect(safeNext('/gestion/abc/sites?x=1')).toBe('/gestion/abc/sites?x=1');
  });

  it('refuse tout le reste, dont un autre site', () => {
    for (const value of [null, '', '/', 'https://evil.example', '//evil.example', '/connexion']) {
      expect(safeNext(value)).toBe('/gestion');
    }
  });
});
