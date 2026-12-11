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
