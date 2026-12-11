import { describe, expect, it } from 'vitest';
import { centsToInput, parseArea, parseEuros } from './money';

describe('saisie des montants', () => {
  it('convertit les écritures françaises en centimes', () => {
    expect(parseEuros('85')).toBe(8500);
    expect(parseEuros('85,5')).toBe(8550);
    expect(parseEuros('85.50')).toBe(8550);
    expect(parseEuros('1 234,56 €')).toBe(123456);
    expect(parseEuros(' 0 ')).toBe(0);
    expect(parseEuros('19,99')).toBe(1999);
  });

  it('refuse le reste', () => {
    for (const bad of ['', 'abc', '-5', '85,555', '8,5,5', '1e3'])
      expect(parseEuros(bad)).toBeNull();
  });

  it('remet un montant dans un champ', () => {
    expect(centsToInput(8500)).toBe('85');
    expect(centsToInput(8550)).toBe('85,50');
  });

  it('lit une surface', () => {
    expect(parseArea('6')).toBe(6);
    expect(parseArea('6,5 m²')).toBe(6.5);
    expect(parseArea('')).toBeNull();
    expect(parseArea('0')).toBeUndefined();
    expect(parseArea('x')).toBeUndefined();
  });
});
