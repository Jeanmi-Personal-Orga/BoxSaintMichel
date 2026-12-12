import { describe, expect, it } from 'vitest';
import { accessShortText, accessText } from './sites.ts';

describe('horaires d’accès d’un site (W19)', () => {
  it('« Accès 7j/7, de 7h à 21h », comme la page publique de la maquette', () => {
    expect(accessText({ days: 'EVERY_DAY', opensAt: '07:00', closesAt: '21:00' })).toBe(
      'Accès 7j/7, de 7h à 21h',
    );
    expect(accessText({ days: 'MON_SAT', opensAt: '08:30', closesAt: '19:00' })).toBe(
      'Accès du lundi au samedi, de 8h30 à 19h',
    );
    expect(accessText({ days: 'MON_FRI', opensAt: null, closesAt: null })).toBe(
      'Accès du lundi au vendredi, 24h/24',
    );
  });

  it('« 7j/7 · 6h – 22h », comme la carte du code d’accès', () => {
    expect(accessShortText({ days: 'EVERY_DAY', opensAt: '06:00', closesAt: '22:00' })).toBe(
      '7j/7 · 6h – 22h',
    );
    expect(accessShortText({ days: 'MON_SAT', opensAt: null, closesAt: null })).toBe(
      'Lun – sam · 24h/24',
    );
  });
});
