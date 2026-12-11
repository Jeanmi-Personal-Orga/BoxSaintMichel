import { describe, expect, it } from 'vitest';
import { formatCents, formatDate, formatShortDate } from './format';

// Espaces insécables d'Intl remplacées pour la lisibilité des attentes.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('formats français', () => {
  it('montants en centimes', () => {
    expect(plain(formatCents(8500))).toBe('85 €');
    expect(plain(formatCents(8550))).toBe('85,50 €');
    expect(plain(formatCents(123456))).toBe('1 234,56 €');
  });

  it('dates à Paris', () => {
    expect(formatDate('2026-12-16')).toBe('16 décembre 2026');
    expect(formatShortDate('2026-12-31T23:30:00Z')).toBe('01/01/2027');
  });
});
