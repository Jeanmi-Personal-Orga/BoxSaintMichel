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
const amount = (cents: number) => {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
};
/** Date `@db.Date` ou instant : jour au format JJ/MM/AAAA. */
const date = (value: Date) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC' }).format(value);

/** Texte saisi (noms, références) : neutralisé s'il commence par = + - @ (formule). */
const text = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
/** Guillemets autour des cellules qui contiennent ; " ou un retour à la ligne. */
const quote = (value: string) =>
  /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export function toCsv(rows: ExportRow[]) {
  const lines = [
    EXPORT_COLUMNS.join(';'),
    ...rows.map((r) =>
      [
        text(r.companyName),
        text(r.siteName),
        text(r.unitReference),
        text(r.tenantName),
        r.kind === 'RENT' ? 'Loyer' : 'Dépôt de garantie',
        r.period ? r.period.toISOString().slice(0, 7) : '',
        // Montants et dates calculés par l'application : jamais neutralisés, sinon « -0,50 »
        // deviendrait du texte dans le tableur.
        amount(r.amountDueCents),
        amount(r.amountPaidCents),
        r.paidAt ? date(r.paidAt) : '',
        r.method ? METHODS[r.method] : '',
        STATUSES[r.status],
        // Numéro gardé après une annulation de saisie : il ne vaut quittance qu'une fois payé.
        text(r.status === 'PAID' ? (r.receiptNumber ?? '') : ''),
      ]
        .map(quote)
        .join(';'),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** Nom du fichier : « paiements-ABCSCI-2026-12.csv », ou sans mois pour tout l'historique. */
export const exportFilename = (companyCode: string, month?: string) =>
  `paiements-${companyCode}${month ? `-${month}` : ''}.csv`;
