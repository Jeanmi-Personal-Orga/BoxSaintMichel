// Export comptable (document Paiements, « Export comptable ») : une ligne par échéance.
// Format pour Excel en français : séparateur « ; », virgule décimale, UTF-8 avec BOM, fins de
// ligne CRLF. Les cellules qui commencent par = + - @ sont neutralisées (injection de formules).

export const EXPORT_COLUMNS = [
  'Société',
  'Site',
  'Box',
  'Locataire',
  'Type',
  'Période',
  'Montant dû',
  'Montant payé',
  'Date de paiement',
  'Mode',
  'Statut',
  'N° de quittance',
] as const;

export type ExportRow = {
  companyName: string;
  siteName: string;
  unitReference: string;
  tenantName: string;
  kind: 'RENT' | 'DEPOSIT';
  period: Date | null;
  amountDueCents: number;
  amountPaidCents: number;
  paidAt: Date | null;
  method: 'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT' | null;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';
  receiptNumber: string | null;
};

const METHODS = {
  CHECK: 'Chèque',
  CASH: 'Espèces',
  TRANSFER: 'Virement',
  DIRECT_DEBIT: 'Prélèvement',
};
const STATUSES = { PENDING: 'À recevoir', PARTIAL: 'Payé en partie', PAID: 'Payé', LATE: 'Impayé' };

/** 8500 → « 85,00 » : nombre que le tableur reconnaît, sans symbole. */
const amount = (cents: number) =>
  `${Math.trunc(cents / 100)},${String(Math.abs(cents) % 100).padStart(2, '0')}`;
/** Date `@db.Date` ou instant : jour au format JJ/MM/AAAA. */
const date = (value: Date) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC' }).format(value);

function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: ExportRow[]) {
  const lines = [
    EXPORT_COLUMNS.join(';'),
    ...rows.map((r) =>
      [
        r.companyName,
        r.siteName,
        r.unitReference,
        r.tenantName,
        r.kind === 'RENT' ? 'Loyer' : 'Dépôt de garantie',
        r.period ? r.period.toISOString().slice(0, 7) : '',
        amount(r.amountDueCents),
        amount(r.amountPaidCents),
        r.paidAt ? date(r.paidAt) : '',
        r.method ? METHODS[r.method] : '',
        STATUSES[r.status],
        r.receiptNumber ?? '',
      ]
        .map(cell)
        .join(';'),
    ),
  ];
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** Nom du fichier : « paiements-ABCSCI-2026-12.csv », ou sans mois pour tout l'historique. */
export const exportFilename = (companyCode: string, month?: string) =>
  `paiements-${companyCode}${month ? `-${month}` : ''}.csv`;
