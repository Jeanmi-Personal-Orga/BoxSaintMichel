import { monthLabel, euros, RECEIPT_TITLES, type ReceiptData } from '../payments/receipt.ts';
import { escapeHtml } from './escape.ts';
import type { MailMessage } from './mailer.ts';

/**
 * Email « Quittance » de la charte éditoriale : objet « Quittance de loyer – [mois] – box
 * [référence] », montant, période, document en pièce jointe. Même forme pour les reçus.
 */
export function receiptEmail(input: { to: string; data: ReceiptData; pdf: Buffer }): MailMessage {
  const { data } = input;
  const { payment, unit, company } = data;
  const month =
    payment.period && payment.paymentKind === 'RENT' ? monthLabel(payment.period) : null;
  const title = RECEIPT_TITLES[data.kind];

  const subject = [
    data.kind === 'PARTIAL_RECEIPT' && month ? `${title} – loyer de ${month}` : title,
    data.kind === 'RENT_RECEIPT' ? month : null,
    `box ${unit.reference}`,
  ]
    .filter(Boolean)
    .join(' – ');

  const paragraphs = [
    `Bonjour ${data.tenant.firstName},`,
    data.kind === 'RENT_RECEIPT'
      ? `${company.name} a bien reçu votre loyer de ${month} pour le box ${unit.reference} : ${euros(payment.amountPaidCents)}. Votre quittance est en pièce jointe.`
      : data.kind === 'DEPOSIT_RECEIPT'
        ? `${company.name} a bien reçu votre dépôt de garantie pour le box ${unit.reference} : ${euros(payment.amountPaidCents)}. Le reçu est en pièce jointe.`
        : `${company.name} a bien reçu ${euros(payment.amountPaidCents)} pour ${month ? `le loyer de ${month}` : 'le dépôt de garantie'} du box ${unit.reference}. Il reste ${euros(payment.amountDueCents - payment.amountPaidCents)} à régler. Le reçu est en pièce jointe.`,
    'Gardez ce document : il prouve votre paiement.',
  ];
  const filename =
    `${data.number ?? title.toLowerCase().replace(/[^a-zà-ÿ]+/g, '-')}-${unit.reference}.pdf`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '');

  return {
    to: input.to,
    subject,
    fromName: `${company.name} via Loumybox`,
    text: `${paragraphs.join('\n\n')}\n`,
    html: paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n'),
    attachments: [{ filename, content: input.pdf, contentType: 'application/pdf' }],
  };
}
