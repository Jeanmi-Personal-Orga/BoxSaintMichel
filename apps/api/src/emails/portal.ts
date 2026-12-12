import { longDate } from '../files/pdf.ts';
import { mail, withCompany } from './applications.ts';

// Emails du portail locataire (W11).

/** Invitation au portail : objet de la charte (« [Société] vous invite sur Loumybox »). */
export function tenantInvitationEmail(input: {
  to: string;
  companyName: string;
  firstName: string;
  units: string[];
  link: string;
}) {
  const boxes =
    input.units.length === 0
      ? ''
      : input.units.length === 1
        ? ` pour le box ${input.units[0]}`
        : ` pour les box ${input.units.join(', ')}`;
  return withCompany(
    input.companyName,
    mail(
      input.to,
      `${input.companyName} vous invite sur Loumybox`,
      [
        `Bonjour ${input.firstName},`,
        `${input.companyName} vous invite à votre espace locataire${boxes} : votre bail, votre code d'accès, vos paiements et vos quittances, au même endroit.`,
        'Créez votre accès avec cette adresse email, ou connectez-vous si vous avez déjà un compte. Le lien est valable 7 jours.',
      ],
      { label: 'Créer mon accès', url: input.link },
    ),
  );
}

/** Message d'un locataire au propriétaire et au gestionnaire ; la réponse part vers le locataire. */
export function tenantMessageEmail(input: {
  to: string;
  replyTo: string;
  tenantName: string;
  unitReference: string;
  subject: string;
  body: string;
  link: string;
}) {
  return {
    ...mail(
      input.to,
      `Message de ${input.tenantName} (box ${input.unitReference}) : ${input.subject}`,
      [
        ...input.body.split(/\n{2,}/),
        `Envoyé depuis l'espace locataire. Répondez à cet email pour écrire à ${input.tenantName}.`,
      ],
      { label: 'Voir la fiche du locataire', url: input.link },
    ),
    fromName: `${input.tenantName} via Loumybox`,
    replyTo: input.replyTo,
    personal: true,
  };
}

/** Document déposé par un locataire depuis son espace (W17), au propriétaire et au gestionnaire. */
export function tenantDocumentEmail(input: {
  to: string;
  tenantName: string;
  unitReference: string;
  documentLabel: string;
  validUntil: Date | null;
  link: string;
}) {
  return mail(
    input.to,
    `${input.documentLabel} de ${input.tenantName} (box ${input.unitReference})`,
    [
      `${input.tenantName} a déposé un document depuis son espace locataire : ${input.documentLabel.toLowerCase()}, pour le box ${input.unitReference}.`,
      ...(input.validUntil ? [`Il est valable jusqu'au ${longDate(input.validUntil)}.`] : []),
      'Vérifiez-le sur la fiche du box, puis validez-le ou refusez-le.',
    ],
    { label: 'Voir la fiche du box', url: input.link },
  );
}

/** Document du locataire refusé par le propriétaire (W17), avec son mot s'il en a laissé un. */
export function tenantDocumentRejectedEmail(input: {
  to: string;
  companyName: string;
  firstName: string;
  unitReference: string;
  documentLabel: string;
  message: string | null;
  link: string;
}) {
  return withCompany(
    input.companyName,
    mail(
      input.to,
      `Document à renvoyer – box ${input.unitReference}`,
      [
        `Bonjour ${input.firstName},`,
        `${input.companyName} n'a pas pu valider votre document : ${input.documentLabel.toLowerCase()}, pour le box ${input.unitReference}.`,
        ...(input.message ? [`Son message : « ${input.message} »`] : []),
        'Vous pouvez en déposer un nouveau depuis votre espace locataire, rubrique « Documents ».',
      ],
      { label: 'Déposer un document', url: input.link },
    ),
  );
}
