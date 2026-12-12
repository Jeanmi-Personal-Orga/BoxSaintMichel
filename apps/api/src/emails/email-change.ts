import { escapeHtml as escape } from './escape.ts';
import type { MailMessage } from './mailer.ts';

/**
 * Envoyé à la nouvelle adresse (W20) : le lien qui la confirme. Tant qu'il n'est pas ouvert,
 * l'ancienne adresse reste celle du compte.
 */
export function emailChangeConfirmEmail(input: {
  to: string;
  firstName: string;
  link: string;
  validHours: number;
}): MailMessage {
  const hello = `Bonjour ${input.firstName},`;
  const intro =
    'Vous avez demandé à utiliser cette adresse pour votre compte Loumybox. Confirmez-la avec ce lien :';
  const after =
    'Vous vous connecterez ensuite avec cette adresse, et nos emails arriveront ici. Votre mot de passe ne change pas.';
  const validity = `Le lien est valable ${input.validHours} heures et ne sert qu'une fois.`;
  const ignore = "Vous n'avez rien demandé ? Ignorez cet email : rien ne change.";
  return {
    to: input.to,
    subject: 'Confirmez votre nouvelle adresse email',
    text: `${hello}\n\n${intro}\n${input.link}\n\n${after}\n\n${validity}\n\n${ignore}\n`,
    html: `<p>${escape(hello)}</p>
<p>${escape(intro)}</p>
<p><a href="${escape(input.link)}">Confirmer cette adresse</a></p>
<p>${escape(after)}</p>
<p>${escape(validity)}</p>
<p>${escape(ignore)}</p>`,
  };
}

/**
 * Envoyé à l'ancienne adresse une fois le changement fait (W20). Si ce n'était pas la personne, le
 * lien rétablit son adresse et ferme toutes les sessions : sans lui, elle perdrait son compte,
 * puisque « mot de passe oublié » écrit désormais à la nouvelle adresse.
 */
export function emailChangedNoticeEmail(input: {
  to: string;
  firstName: string;
  newEmail: string;
  revertLink: string;
  validDays: number;
}): MailMessage {
  const hello = `Bonjour ${input.firstName},`;
  const done = `L'adresse email de votre compte Loumybox est maintenant ${input.newEmail}. C'est avec elle que vous vous connecterez, et nos prochains emails y arriveront.`;
  const notYou = `Ce n'est pas vous ? Ce lien remet votre ancienne adresse et déconnecte tous les appareils. Il est valable ${input.validDays} jours :`;
  const thenReset = 'Choisissez ensuite un nouveau mot de passe.';
  return {
    to: input.to,
    subject: 'Votre adresse email Loumybox a changé',
    text: `${hello}\n\n${done}\n\n${notYou}\n${input.revertLink}\n\n${thenReset}\n`,
    html: `<p>${escape(hello)}</p>
<p>${escape(done)}</p>
<p>${escape(notYou)}</p>
<p><a href="${escape(input.revertLink)}">Remettre mon ancienne adresse</a></p>
<p>${escape(thenReset)}</p>`,
  };
}
