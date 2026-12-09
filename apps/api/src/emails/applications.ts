import { formatDayMonth } from '../dates.ts';
import { escapeHtml } from './escape.ts';
import type { MailMessage } from './mailer.ts';

// Emails des demandes (charte éditoriale, tableau des emails). Modèles définitifs avec E1.

function mail(
  to: string,
  subject: string,
  paragraphs: string[],
  link?: { label: string; url: string },
) {
  const text = [...paragraphs, ...(link ? [`${link.label} : ${link.url}`] : [])].join('\n\n');
  const html = [
    ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
    ...(link ? [`<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a></p>`] : []),
  ].join('\n');
  return { to, subject, text: `${text}\n`, html } satisfies MailMessage;
}

/** « Demande reçue (propriétaire) » : nom du candidat, box, bouton, date d'expiration. */
export function applicationReceivedEmail(input: {
  to: string;
  unitReference: string;
  siteName: string;
  candidateName: string;
  expiresAt: Date;
  link: string;
}) {
  return mail(
    input.to,
    `Nouvelle demande pour le box ${input.unitReference}`,
    [
      `${input.candidateName} demande le box ${input.unitReference} sur le site ${input.siteName}.`,
      `Sans réponse, la demande expire le ${formatDayMonth(input.expiresAt)}.`,
    ],
    { label: 'Voir la demande', url: input.link },
  );
}

/** « Demande acceptée (candidat) » : prochaines étapes. */
export function applicationAcceptedEmail(input: {
  to: string;
  unitReference: string;
  companyName: string;
  paymentReference: string;
}) {
  return mail(input.to, `Votre demande pour le box ${input.unitReference} est acceptée`, [
    `${input.companyName} a accepté votre demande pour le box ${input.unitReference}.`,
    `Prochaines étapes : vous recevrez votre bail à signer, puis vous réglerez le premier loyer et le dépôt de garantie. Pour un virement, indiquez la référence ${input.paymentReference} en libellé.`,
  ]);
}

/** « Demande refusée (candidat) » : refus sobre, sans justification, lien vers les box libres. */
export function applicationRejectedEmail(input: {
  to: string;
  unitReference: string;
  siteName: string;
  siteLink: string;
}) {
  return mail(
    input.to,
    `Votre demande pour le box ${input.unitReference}`,
    [
      `Votre demande pour le box ${input.unitReference} n'a pas été retenue.`,
      `D'autres box sont peut-être libres sur le site ${input.siteName}.`,
    ],
    { label: 'Voir les box libres', url: input.siteLink },
  );
}
