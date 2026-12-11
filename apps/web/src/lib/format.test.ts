import { describe, expect, it } from 'vitest';
import {
  dayInput,
  formatCents,
  formatDate,
  formatMonth,
  formatShortDate,
  parisToday,
  timeLeft,
} from './format';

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

describe('mois et délais', () => {
  it('lit le mois d’une échéance sans glisser au mois précédent', () => {
    expect(formatMonth('2026-12-01T00:00:00.000Z')).toBe('décembre 2026');
    expect(formatMonth('2027-01-01T00:00:00.000Z')).toBe('janvier 2027');
  });

  it('compte les jours en dates de Paris', () => {
    const now = new Date('2026-12-10T22:30:00Z'); // 23 h 30 à Paris, le 10
    expect(timeLeft('2026-12-10T23:30:00Z', now)).toBe('demain'); // 0 h 30 le 11 à Paris
    expect(timeLeft('2026-12-10T22:45:00Z', now)).toBe('aujourd’hui');
    expect(timeLeft('2026-12-17T09:00:00Z', now)).toBe('dans 7 jours');
    expect(timeLeft('2026-12-01T09:00:00Z', now)).toBe('aujourd’hui');
  });
});

describe('dates des formulaires', () => {
  it('donne le jour de Paris, pas celui de Londres', () => {
    expect(parisToday(new Date('2026-12-10T23:30:00Z'))).toBe('2026-12-11');
    expect(parisToday(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
  });

  it('lit une date de l’API dans un champ date', () => {
    expect(dayInput('2026-12-10T00:00:00.000Z')).toBe('2026-12-10');
    expect(dayInput(null)).toBe('');
  });
});
