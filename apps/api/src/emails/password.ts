import { escapeHtml as escape } from './escape.ts';
import type { MailMessage } from './mailer.ts';

/**
 * Email « Mot de passe oublié » (charte éditoriale) : le lien, sa durée, et que faire si l'on
 * n'a rien demandé.
 */
export function passwordResetEmail(input: {
  to: string;
  firstName: string;
  link: string;
  validMinutes: number;
}): MailMessage {
  const hello = `Bonjour ${input.firstName},`;
  const intro =
    'Vous avez demandé à changer le mot de passe de votre compte Loumybox. Choisissez-en un nouveau avec ce lien :';
  const validity = `Le lien est valable ${input.validMinutes} minutes et ne sert qu'une fois.`;
  const ignore =
    "Vous n'avez rien demandé ? Ignorez cet email : votre mot de passe actuel reste le même.";
  return {
    to: input.to,
    subject: 'Changer votre mot de passe Loumybox',
    text: `${hello}\n\n${intro}\n${input.link}\n\n${validity}\n\n${ignore}\n`,
    html: `<p>${escape(hello)}</p>
<p>${escape(intro)}</p>
<p><a href="${escape(input.link)}">Choisir un nouveau mot de passe</a></p>
<p>${escape(validity)}</p>
<p>${escape(ignore)}</p>`,
  };
}
