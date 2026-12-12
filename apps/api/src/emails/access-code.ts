import { mail, withCompany } from './applications.ts';
import type { MailMessage } from './mailer.ts';

// Email « Code d'accès » (W14) : envoyé quand le propriétaire confirme le premier paiement
// (document Paiements), puis de nouveau s'il change le code du box.

/** Code affiché dans la copie rangée de l'email : il n'est gardé en clair nulle part. */
export const MASKED_CODE = '••••';

export function accessCodeEmail(input: {
  to: string;
  companyName: string;
  firstName: string;
  unitReference: string;
  siteName: string;
  siteAddress: string;
  code: string;
  changed: boolean;
  link: string;
}): MailMessage {
  const subject = input.changed
    ? `Nouveau code d'accès – box ${input.unitReference}`
    : `Votre code d'accès – box ${input.unitReference}`;
  return withCompany(
    input.companyName,
    mail(
      input.to,
      subject,
      [
        `Bonjour ${input.firstName},`,
        input.changed
          ? `${input.companyName} a changé le code d'accès de votre box ${input.unitReference} (${input.siteName}). L'ancien code ne fonctionne plus.`
          : `${input.companyName} a bien reçu votre premier paiement. Votre box ${input.unitReference} vous attend : ${input.siteName}, ${input.siteAddress}.`,
        `Code d'accès : ${input.code}`,
        'Gardez-le pour vous. Il reste aussi dans votre espace locataire, avec votre bail et vos quittances.',
      ],
      { label: 'Ouvrir mon espace', url: input.link },
    ),
  );
}
