import { formatDayMonth } from '../dates.ts';
import { escapeHtml } from './escape.ts';
import type { MailMessage } from './mailer.ts';

// Emails des demandes (charte éditoriale, tableau des emails). Modèles définitifs avec E1.

export function mail(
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

/** Email au nom de la société (charte éditoriale) : « ABCSCI via Loumybox ». */
export const withCompany = <T extends MailMessage>(
  companyName: string,
  message: T,
): T & { fromName: string } => ({
  ...message,
  fromName: `${companyName} via Loumybox`,
});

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
  /** Page du bail dans l'espace locataire. */
  leaseLink: string;
}) {
  return withCompany(
    input.companyName,
    mail(
      input.to,
      `Votre demande pour le box ${input.unitReference} est acceptée`,
      [
        `${input.companyName} a accepté votre demande pour le box ${input.unitReference}.`,
        `Prochaines étapes : lisez et signez votre bail dans votre espace, puis réglez le premier loyer et le dépôt de garantie. Pour un virement, indiquez la référence ${input.paymentReference} en libellé.`,
      ],
      { label: 'Lire et signer le bail', url: input.leaseLink },
    ),
  );
}

/** « Bail signé (propriétaire) » : le locataire a signé, le bail est à activer. */
export function leaseSignedEmail(input: {
  to: string;
  unitReference: string;
  siteName: string;
  tenantName: string;
  link: string;
}) {
  return mail(
    input.to,
    `Bail signé pour le box ${input.unitReference}`,
    [
      `${input.tenantName} a signé le bail du box ${input.unitReference} sur le site ${input.siteName}.`,
      `Activez le bail à la réception du premier paiement : les échéances sont alors créées et le locataire reçoit son code d'accès.`,
    ],
    { label: 'Voir le bail', url: input.link },
  );
}

/** « Demande refusée (candidat) » : refus sobre, sans justification, lien vers les box libres. */
export function applicationRejectedEmail(input: {
  to: string;
  companyName: string;
  unitReference: string;
  siteName: string;
  siteLink: string;
}) {
  return withCompany(
    input.companyName,
    mail(
      input.to,
      `Votre demande pour le box ${input.unitReference}`,
      [
        `Votre demande pour le box ${input.unitReference} n'a pas été retenue.`,
        `D'autres box sont peut-être libres sur le site ${input.siteName}.`,
      ],
      { label: 'Voir les box libres', url: input.siteLink },
    ),
  );
}

/** « Pièce à renvoyer (candidat) » : quelle pièce, pourquoi, avant quand. */
export function documentRequestedEmail(input: {
  to: string;
  companyName: string;
  unitReference: string;
  siteName: string;
  documentLabel: string;
  reasonLabel: string;
  message: string | null;
  dueAt: Date;
  link: string;
}) {
  return withCompany(
    input.companyName,
    mail(
      input.to,
      `Une pièce est à renvoyer pour le box ${input.unitReference}`,
      [
        `Pour votre demande du box ${input.unitReference} sur le site ${input.siteName}, le propriétaire vous demande une nouvelle pièce : ${input.documentLabel.toLowerCase()} (${input.reasonLabel.toLowerCase()}).`,
        ...(input.message ? [`Son message : « ${input.message} »`] : []),
        `Envoyez-la avant le ${formatDayMonth(input.dueAt)}. Sans nouvelle pièce, la demande sera annulée.`,
      ],
      { label: 'Envoyer la pièce', url: input.link },
    ),
  );
}
