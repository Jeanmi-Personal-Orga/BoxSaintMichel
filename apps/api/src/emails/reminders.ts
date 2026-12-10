import { formatDayMonth } from '../dates.ts';
import { euros, monthLabel } from '../payments/receipt.ts';
import { escapeHtml } from './escape.ts';
import type { MailMessage } from './mailer.ts';

export type ReminderEmailInput = {
  to: string;
  /** Texte de la relance : 1 (5 jours), 2 (15 jours), 3 (30 jours). */
  level: 1 | 2 | 3;
  tenantFirstName: string;
  company: { name: string; email: string; address: string | null };
  unitReference: string;
  paymentReference: string;
  payment: { kind: 'RENT' | 'DEPOSIT'; period: Date | null; dueDate: Date; remainingCents: number };
};

/**
 * Relances de la charte éditoriale (tableau des emails) : niveau 1 « paiement en attente »,
 * niveau 2 « toujours en attente », niveau 3 « merci de régulariser » (sous 8 jours, sans menace
 * ni mention de poursuites). Réponse à l'adresse de la société.
 */
export function reminderEmail(input: ReminderEmailInput): MailMessage {
  const { payment, company } = input;
  const what =
    payment.kind === 'RENT' && payment.period
      ? `Loyer de ${monthLabel(payment.period)}`
      : `Dépôt de garantie du box ${input.unitReference}`;
  const the =
    payment.kind === 'RENT' && payment.period
      ? `le loyer de ${monthLabel(payment.period)} du box ${input.unitReference}`
      : `le dépôt de garantie du box ${input.unitReference}`;
  const amount = euros(payment.remainingCents);
  const howToPay = `Pour un virement, indiquez la référence ${input.paymentReference} en libellé. Vous pouvez aussi régler par chèque ou en espèces auprès de ${company.name}.`;
  const details = [company.email, company.address].filter(Boolean).join(', ');
  const contact = details ? `${company.name} : ${details}.` : `${company.name}.`;

  const [subject, body] = {
    1: [
      `${what} : paiement en attente`,
      [
        `Sauf erreur de notre part, ${the} (${amount}) n’a pas encore été reçu.`,
        howToPay,
        'Si vous avez déjà payé, ne tenez pas compte de ce message.',
      ],
    ],
    2: [
      `${what} toujours en attente`,
      [
        `Nous n’avons toujours pas reçu ${the} : ${amount}, dû le ${formatDayMonth(payment.dueDate)}.`,
        howToPay,
        `En cas de difficulté, contactez ${company.name} en répondant à ce message : une solution peut souvent être trouvée.`,
      ],
    ],
    3: [
      `${what} : merci de régulariser`,
      [
        `${capitalize(the)} reste impayé : ${amount}, dû le ${formatDayMonth(payment.dueDate)}.`,
        `Merci de régulariser ce paiement sous 8 jours. ${howToPay}`,
        `Pour en parler : ${contact}`,
      ],
    ],
  }[input.level] as [string, string[]];

  const paragraphs = [`Bonjour ${input.tenantFirstName},`, ...body];
  return {
    to: input.to,
    subject,
    fromName: `${company.name} via Loumybox`,
    ...(company.email ? { replyTo: company.email } : {}),
    text: `${paragraphs.join('\n\n')}\n`,
    html: paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n'),
  };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
