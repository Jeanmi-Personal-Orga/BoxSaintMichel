import { COMPANY_ROLE_LABELS, type CompanyRole } from '@loumybox/shared';
import type { MailMessage } from './mailer.ts';

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Email « Invitation d'un membre » (charte éditoriale) : qui invite, avec quel rôle,
 * bouton « Accepter l'invitation », validité 7 jours. Modèle définitif avec E1.
 */
export function invitationEmail(input: {
  to: string;
  companyName: string;
  inviterName: string;
  role: CompanyRole;
  link: string;
  validDays: number;
}): MailMessage {
  const role = COMPANY_ROLE_LABELS[input.role];
  // Élision devant une voyelle : « en tant qu'associé », « en tant que gestionnaire ».
  const asRole = /^[aeiouyéè]/i.test(role) ? `en tant qu'${role}` : `en tant que ${role}`;
  const intro = `${input.inviterName} vous invite à rejoindre ${input.companyName} sur Loumybox, ${asRole}.`;
  const validity = `Cette invitation est valable ${input.validDays} jours.`;
  return {
    to: input.to,
    subject: `${input.companyName} vous invite sur Loumybox`,
    text: `${intro}\n\nAccepter l'invitation : ${input.link}\n\n${validity}\n`,
    html: `<p>${escape(intro)}</p>
<p><a href="${escape(input.link)}">Accepter l'invitation</a></p>
<p>${escape(validity)}</p>`,
  };
}
