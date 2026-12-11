import { describe, expect, it } from 'vitest';
import { importContentType, importSummary } from './import-file';

describe('import de box', () => {
  it('annonce le type d’après l’extension', () => {
    expect(importContentType('Box.XLSX')).toMatch(/spreadsheetml/);
    expect(importContentType('export.csv')).toBe('text/csv');
    expect(importContentType('ancien.xls')).toBeNull();
    expect(importContentType('photo.png')).toBeNull();
  });

  it('résume le résultat', () => {
    expect(importSummary(38, 2)).toBe('38 box importés, 2 lignes ignorées.');
    expect(importSummary(1, 1)).toBe('1 box importé, 1 ligne ignorée.');
    expect(importSummary(40, 0)).toBe('40 box importés.');
    expect(importSummary(0, 3)).toBe('0 box importé, 3 lignes ignorées.');
  });
});
