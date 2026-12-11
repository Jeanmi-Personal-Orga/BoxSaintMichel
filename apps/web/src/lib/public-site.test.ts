import { describe, expect, it } from 'vitest';
import {
  areaLabel,
  areaTitle,
  dueAtStart,
  modeTexts,
  priceRange,
  requestPath,
} from './public-site';

const nbsp = (s: string | null) => s?.replace(/[\u00a0\u202f]/g, ' ');

describe('page publique', () => {
  it('fourchette de prix', () => {
    expect(nbsp(priceRange([{ monthlyRentCents: 4500 }, { monthlyRentCents: 14000 }]))).toBe(
      'De 45 à 140 € par mois',
    );
    expect(nbsp(priceRange([{ monthlyRentCents: 6550 }]))).toBe('65,50 € par mois');
    expect(priceRange([])).toBe(null);
  });
  it('surfaces', () => {
    expect(areaTitle([{ areaM2: 3 }, { areaM2: 15 }, { areaM2: null }])).toBe(
      'Des box de 3 à 15 m²',
    );
    expect(areaTitle([{ areaM2: 2.5 }])).toBe('Des box de 2,5 m²');
    expect(areaTitle([{ areaM2: null }])).toBe('Des box');
    expect(areaLabel(null)).toBe(null);
  });
  it('textes selon le mode', () => {
    expect(modeTexts('REQUEST', 'CFVSCI').action).toBe('Demander ce box');
    expect(modeTexts('DIRECT', 'CFVSCI').action).toBe('Louer ce box');
    expect(modeTexts('REQUEST', 'CFVSCI').note).toContain('CFVSCI doit d’abord accepter');
  });
  it('à régler à l’entrée et adresse du tunnel', () => {
    expect(dueAtStart({ monthlyRentCents: 6500, depositCents: 6500 })).toBe(13000);
    expect(requestPath('box-saint-michel', 'u1', 2)).toBe(
      '/sites/box-saint-michel/demande?box=u1&etape=2',
    );
  });
});
