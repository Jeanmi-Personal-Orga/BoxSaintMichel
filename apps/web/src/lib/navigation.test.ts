import { describe, expect, it } from 'vitest';
import { safeNext, sectionOf } from './navigation';

describe('retour après connexion', () => {
  it("garde une page de l'espace de gestion", () => {
    expect(safeNext('/gestion/abc/sites?x=1')).toBe('/gestion/abc/sites?x=1');
  });

  it('garde une invitation à accepter', () => {
    expect(safeNext('/invitations/jeton')).toBe('/invitations/jeton');
    expect(safeNext('/invitation-locataire/jeton')).toBe('/invitation-locataire/jeton');
  });

  it('garde une demande de box en cours', () => {
    expect(safeNext('/sites/bsm/demande?box=u1&etape=2')).toBe('/sites/bsm/demande?box=u1&etape=2');
  });

  it('garde une page de l’espace locataire', () => {
    expect(safeNext('/espace/bail/l1')).toBe('/espace/bail/l1');
  });

  it('prend la page par défaut donnée', () => {
    expect(safeNext(null, '/gestion/prise-en-main')).toBe('/gestion/prise-en-main');
    expect(safeNext('/invitations', '/x')).toBe('/x');
  });

  it('refuse tout le reste, dont un autre site', () => {
    for (const value of [null, '', '/', 'https://evil.example', '//evil.example', '/connexion']) {
      expect(safeNext(value)).toBe('/gestion');
    }
  });
});

describe('rubrique du menu', () => {
  it('range chaque page sous sa rubrique', () => {
    expect(sectionOf('/gestion/abc')).toBe('');
    expect(sectionOf('/gestion/abc/sites')).toBe('/sites');
    expect(sectionOf('/gestion/abc/sites/s1')).toBe('/sites');
    expect(sectionOf('/gestion/abc/box/b1')).toBe('/sites');
    expect(sectionOf('/gestion/abc/locataires/t1')).toBe('/locataires');
    expect(sectionOf('/gestion/abc/compte')).toBe('/compte');
    expect(sectionOf('/gestion/abc/inconnue')).toBe('');
  });
});
