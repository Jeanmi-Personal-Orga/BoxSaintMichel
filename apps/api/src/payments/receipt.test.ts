import { describe, expect, it } from 'vitest';
import { receiptEmail } from '../emails/receipts.ts';
import { companyCode, receiptKind, renderReceipt, type ReceiptData } from './receipt.ts';

const data = (over: Partial<ReceiptData> = {}): ReceiptData => ({
  kind: 'RENT_RECEIPT',
  number: 'ABCSCI-2027-0001',
  issuedAt: new Date('2027-01-05T10:00:00Z'),
  company: { name: 'ABCSCI', legalForm: 'SCI', siret: null, address: null },
  tenant: { firstName: 'Sophie', lastName: 'Bernard', address: null },
  unit: { reference: 'A07', siteName: 'Les Box du Moulin', siteAddress: '1 chemin du Moulin' },
  payment: {
    paymentKind: 'RENT',
    period: new Date('2027-01-01T00:00:00Z'),
    amountDueCents: 8500,
    amountPaidCents: 8500,
    paidAt: new Date('2027-01-05T00:00:00Z'),
    method: 'TRANSFER',
  },
  ...over,
});

describe('quittances et reçus', () => {
  it('quittance pour un loyer soldé, reçu de dépôt, reçu partiel sinon', () => {
    const due = { amountDueCents: 8500 };
    expect(receiptKind({ kind: 'RENT', ...due, amountPaidCents: 8500 })).toBe('RENT_RECEIPT');
    expect(receiptKind({ kind: 'DEPOSIT', ...due, amountPaidCents: 8500 })).toBe('DEPOSIT_RECEIPT');
    expect(receiptKind({ kind: 'RENT', ...due, amountPaidCents: 100 })).toBe('PARTIAL_RECEIPT');
    expect(receiptKind({ kind: 'DEPOSIT', ...due, amountPaidCents: 100 })).toBe('PARTIAL_RECEIPT');
  });

  it('code de la société dans le numéro : lettres et chiffres, sans accents', () => {
    expect(companyCode('ABCSCI')).toBe('ABCSCI');
    expect(companyCode('SCI Loumie')).toBe('SCILOUMIE');
    expect(companyCode('Société Évêché & Fils 2')).toBe('SOCIETEEVECH');
    expect(companyCode('—')).toBe('LBX');
  });

  it('PDF d’une page avec les polices de la charte intégrées', async () => {
    const pdf = await renderReceipt(data());
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const raw = pdf.toString('latin1');
    expect(raw).toMatch(/\/Type \/Page\b/);
    expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(1);
    expect(raw).toContain('Inter-Regular');
    expect(raw).toContain('CormorantGaramond-Regular');
  });

  it('email au nom de la société, objet de la charte éditoriale, PDF joint', () => {
    const pdf = Buffer.from('%PDF-');
    const rent = receiptEmail({ to: 'sophie@example.test', data: data(), pdf });
    expect(rent.subject).toBe('Quittance de loyer – janvier 2027 – box A07');
    expect(rent.fromName).toBe('ABCSCI via Loumybox');
    expect(rent.text).toContain('85,00');
    expect(rent.attachments).toEqual([
      { filename: 'ABCSCI-2027-0001-A07.pdf', content: pdf, contentType: 'application/pdf' },
    ]);

    const partial = receiptEmail({
      to: 'x@example.test',
      pdf,
      data: data({
        kind: 'PARTIAL_RECEIPT',
        number: null,
        payment: { ...data().payment, amountPaidCents: 3000 },
      }),
    });
    expect(partial.subject).toBe('Reçu de paiement – loyer de janvier 2027 – box A07');
    expect(partial.text).toMatch(/reste 55,00\s€ à régler/i);
    expect(partial.attachments![0]!.filename).toBe('recu-de-paiement-A07.pdf');

    const deposit = receiptEmail({
      to: 'x@example.test',
      pdf,
      data: data({
        kind: 'DEPOSIT_RECEIPT',
        number: null,
        payment: { ...data().payment, paymentKind: 'DEPOSIT', period: null },
      }),
    });
    expect(deposit.subject).toBe('Reçu de dépôt de garantie – box A07');
  });
});
