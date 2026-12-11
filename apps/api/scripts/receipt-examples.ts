/**
 * Génère les exemples de quittance et de reçus de docs/exemples/paiements, avec le code réel
 * (données fictives). À relancer après toute modification de la mise en page :
 * node scripts/receipt-examples.ts
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { renderReceipt, type ReceiptData } from '../src/payments/receipt.ts';

const out = (name: string) =>
  fileURLToPath(new URL(`../../../docs/exemples/paiements/${name}`, import.meta.url));
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

const base: Omit<ReceiptData, 'kind' | 'number' | 'payment'> = {
  issuedAt: new Date('2027-01-05T10:30:00Z'),
  company: {
    name: 'ABCSCI',
    legalForm: 'Société civile immobilière',
    siret: '000 000 000 00000 (fictif)',
    address: '12 rue des Exemples, 35000 Rennes',
  },
  tenant: {
    firstName: 'Sophie',
    lastName: 'Bernard',
    address: '4 allée des Tilleuls, 35000 Rennes',
  },
  unit: {
    reference: 'A07',
    siteName: 'Les Box du Moulin',
    siteAddress: '1 chemin du Moulin, 35000 Rennes',
  },
};

const examples: [string, ReceiptData][] = [
  [
    'quittance-loyer.pdf',
    {
      ...base,
      kind: 'RENT_RECEIPT',
      number: 'ABCSCI-2027-0001',
      payment: {
        paymentKind: 'RENT',
        period: day('2027-01-01'),
        amountDueCents: 8500,
        amountPaidCents: 8500,
        paidAt: day('2027-01-05'),
        method: 'TRANSFER',
      },
    },
  ],
  [
    'recu-paiement-partiel.pdf',
    {
      ...base,
      kind: 'PARTIAL_RECEIPT',
      number: null,
      payment: {
        paymentKind: 'RENT',
        period: day('2027-01-01'),
        amountDueCents: 8500,
        amountPaidCents: 3000,
        paidAt: day('2027-01-04'),
        method: 'CASH',
      },
    },
  ],
  [
    'recu-depot-garantie.pdf',
    {
      ...base,
      kind: 'DEPOSIT_RECEIPT',
      number: null,
      payment: {
        paymentKind: 'DEPOSIT',
        period: null,
        amountDueCents: 8500,
        amountPaidCents: 8500,
        paidAt: day('2026-06-01'),
        method: 'CHECK',
      },
    },
  ],
];

for (const [name, data] of examples) {
  await writeFile(out(name), await renderReceipt(data));
  console.log(`docs/exemples/paiements/${name}`);
}
