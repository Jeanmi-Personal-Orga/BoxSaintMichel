import { describe, expect, it } from 'vitest';
import { EXPORT_COLUMNS, exportFilename, type ExportRow, toCsv } from './export.ts';

const row = (over: Partial<ExportRow> = {}): ExportRow => ({
  companyName: 'ABCSCI',
  siteName: 'Les Box du Moulin',
  unitReference: 'A07',
  tenantName: 'Sophie Bernard',
  kind: 'RENT',
  period: new Date('2026-12-01T00:00:00Z'),
  amountDueCents: 8500,
  amountPaidCents: 8500,
  paidAt: new Date('2026-12-05T00:00:00Z'),
  method: 'TRANSFER',
  status: 'PAID',
  receiptNumber: 'ABCSCI-2026-0007',
  ...over,
});

const lines = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n');

describe('toCsv', () => {
  it('écrit un BOM, l’en-tête et des lignes CRLF séparées par « ; »', () => {
    const csv = toCsv([row()]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(lines(csv)[0]).toBe(EXPORT_COLUMNS.join(';'));
    expect(lines(csv)[1]).toBe(
      'ABCSCI;Les Box du Moulin;A07;Sophie Bernard;Loyer;2026-12;85,00;85,00;05/12/2026;Virement;Payé;ABCSCI-2026-0007',
    );
  });

  it('dépôt, impayé sans paiement : cellules vides et libellés français', () => {
    const csv = toCsv([
      row({
        kind: 'DEPOSIT',
        period: null,
        amountPaidCents: 0,
        paidAt: null,
        method: null,
        status: 'LATE',
        receiptNumber: null,
      }),
    ]);
    expect(lines(csv)[1]).toBe(
      'ABCSCI;Les Box du Moulin;A07;Sophie Bernard;Dépôt de garantie;;85,00;0,00;;;Impayé;',
    );
  });

  it('numéro de quittance réservé mais échéance de nouveau impayée : cellule vide', () => {
    const csv = toCsv([row({ status: 'LATE', amountPaidCents: 0, paidAt: null, method: null })]);
    expect(lines(csv)[1]!.endsWith(';Impayé;')).toBe(true);
  });

  it('montants : centimes sur deux chiffres, signe conservé sous un euro', () => {
    const csv = toCsv([
      row({ amountDueCents: 4205, amountPaidCents: -50 }),
      row({ amountDueCents: 123456, amountPaidCents: 7 }),
    ]);
    expect(lines(csv)[1]).toContain(';42,05;-0,50;');
    expect(lines(csv)[2]).toContain(';1234,56;0,07;');
  });

  it('neutralise les formules et met entre guillemets ; " et retours à la ligne', () => {
    const csv = toCsv([
      row({ tenantName: '=HYPERLINK("x")', siteName: 'Site; "Nord"', unitReference: '@A1' }),
    ]);
    const line = lines(csv)[1]!;
    expect(line).toContain(`;"'=HYPERLINK(""x"")";`);
    expect(line).toContain(`;"Site; ""Nord""";`);
    expect(line).toContain(`;'@A1;`);
    expect(toCsv([row({ tenantName: 'Anne\nMarie' })])).toContain('"Anne\nMarie"');
  });

  it('aucune ligne : en-tête seul', () => {
    expect(lines(toCsv([]))).toEqual([EXPORT_COLUMNS.join(';'), '']);
  });
});

describe('exportFilename', () => {
  it('avec ou sans mois', () => {
    expect(exportFilename('ABCSCI', '2026-12')).toBe('paiements-ABCSCI-2026-12.csv');
    expect(exportFilename('ABCSCI')).toBe('paiements-ABCSCI.csv');
  });
});
