import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv, parseNumber, readUnitsFile, XLSX_TYPE } from './import.ts';

const csv = (text: string, encoding: BufferEncoding = 'utf8') => Buffer.from(text, encoding);

describe('nombres', () => {
  it.each([
    [85, 85],
    ['85', 85],
    ['65,00 €', 65],
    ['1 250,50', 1250.5],
    ['1 250,50 €', 1250.5],
    ['6 m²', 6],
    ['', null],
    [null, null],
  ])('%j → %j', (input, expected) => {
    expect(parseNumber(input)).toBe(expected);
  });

  it('signale une valeur illisible', () => {
    expect(parseNumber('quatre-vingts')).toBeNaN();
  });
});

describe('CSV', () => {
  it('lit les points-virgules, les guillemets et les fins de ligne Windows', () => {
    expect(parseCsv(csv('Référence;Loyer\r\n"A;01";85\r\n"dit ""B""";65\r\n'))).toEqual([
      ['Référence', 'Loyer'],
      ['A;01', '85'],
      ['dit "B"', '65'],
    ]);
  });

  it('lit un CSV enregistré par Excel en Windows-1252', () => {
    // « Référence;Dépôt » en Windows-1252 : é = 0xE9, ô = 0xF4.
    const latin1 = Buffer.from(
      [...'R', 0xe9, ...'f', 0xe9, ...'rence;D', 0xe9, ...'p', 0xf4, ...'t\n'].map((c) =>
        typeof c === 'string' ? c.charCodeAt(0) : c,
      ),
    );
    expect(parseCsv(latin1)[0]).toEqual(['Référence', 'Dépôt']);
  });
});

describe("fichier d'import", () => {
  it('lit le fichier Excel de 40 box', async () => {
    const file = readFileSync(new URL('./fixtures/40-box.xlsx', import.meta.url));
    const { rows, errors } = await readUnitsFile(file, XLSX_TYPE);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(40);
    expect(rows[0]).toEqual({
      line: 2,
      unit: {
        reference: 'C01',
        areaM2: 4.5,
        monthlyRentCents: 6500,
        depositCents: 6500,
        planX: null,
        planY: null,
      },
    });
  });

  it('reconnaît les en-têtes sans accents ni unités, dans le désordre', async () => {
    const { rows } = await readUnitsFile(
      csv('loyer mensuel;REF;Caution;Surface m2\n85;A07;85;6\n'),
      'text/csv',
    );
    expect(rows[0]?.unit).toMatchObject({
      reference: 'A07',
      monthlyRentCents: 8500,
      depositCents: 8500,
      areaM2: 6,
    });
  });

  it('renvoie chaque ligne en erreur avec son numéro et la raison', async () => {
    const file = csv(
      [
        'Référence;Loyer;Surface',
        'A01;85;6',
        ';85;6',
        'A01;90;6',
        'A03;;6',
        'A04;cher;6',
        'A05;85;-2',
        ';;',
        'A06;70;',
      ].join('\n'),
    );
    const { rows, errors } = await readUnitsFile(file, 'text/csv');
    expect(rows.map((r) => r.unit.reference)).toEqual(['A01', 'A06']);
    expect(errors).toEqual([
      { line: 3, message: 'Référence manquante.' },
      { line: 4, reference: 'A01', message: 'Référence A01 en double (déjà ligne 2).' },
      { line: 5, reference: 'A03', message: 'Loyer manquant.' },
      { line: 6, reference: 'A04', message: 'Loyer illisible.' },
      { line: 7, reference: 'A05', message: 'Surface invalide.' },
    ]);
  });

  it('refuse un fichier sans les colonnes obligatoires', async () => {
    await expect(readUnitsFile(csv('Nom;Prix du café\nx;1\n'), 'text/csv')).rejects.toMatchObject({
      code: 'IMPORT_INVALID_FILE',
    });
  });

  it('refuse un faux fichier Excel', async () => {
    await expect(readUnitsFile(csv('pas un xlsx'), XLSX_TYPE)).rejects.toMatchObject({
      code: 'IMPORT_INVALID_FILE',
    });
  });
});
