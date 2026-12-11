import { escapeHtml as escape } from './escape.ts';
import type { MailMessage } from './mailer.ts';

/**
 * Mise en page commune des emails (charte graphique) : une colonne de 600 px, styles en ligne
 * (les messageries ignorent souvent les feuilles de style), un vrai bouton pour l'action
 * principale, un pied qui dit qui écrit et pourquoi. Les modèles n'écrivent que le contenu.
 */
const COLORS = {
  page: '#f6f3ee',
  card: '#ffffff',
  text: '#0f1b2d',
  muted: '#5b6676',
  border: '#e4e7eb',
  primary: '#1f5f6b',
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

/** Paragraphe qui ne contient qu'un lien : l'action principale de l'email, rendue en bouton. */
const ACTION = /<p><a href="([^"]*)">([^<]*)<\/a><\/p>/g;

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px">` +
  `<tr><td style="border-radius:10px;background:${COLORS.primary}">` +
  `<a href="${href}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px">${label}</a>` +
  `</td></tr></table>`;

export type LayoutOptions = {
  /** Adresse du site, pour le lien du pied. */
  webUrl: string;
};

/** Texte d'aperçu affiché après l'objet dans la liste des emails : la première phrase. */
export const preheader = (text: string) =>
  (text.split('\n').find((line) => line.trim()) ?? '').trim().slice(0, 140);

/** Le pied, en clair : qui envoie l'email et pourquoi on le reçoit. */
export function footerLines(fromName: string | undefined) {
  const company = fromName?.replace(/ via Loumybox$/, '');
  return [
    company
      ? `Email envoyé par Loumybox pour le compte de ${company}.`
      : 'Email envoyé par Loumybox, la gestion en ligne des box de stockage.',
    'Vous le recevez parce que vous avez un compte, une demande ou une location sur Loumybox.',
  ];
}

/** Email complet, prêt à partir : document HTML mis en page et texte avec le même pied. */
export function withLayout(message: MailMessage, options: LayoutOptions): MailMessage {
  const footer = footerLines(message.fromName);
  const site = options.webUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const body = message.html
    .replace(ACTION, (_, href: string, label: string) => button(href, label))
    .replace(/<p>/g, `<p style="margin:0 0 16px">`);
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(message.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preheader(message.text))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLORS.page}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="padding:0 8px 20px;font-family:${SERIF};font-size:26px;line-height:32px;color:${COLORS.text}">Loumybox</td></tr>
<tr><td style="background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:16px;padding:32px 32px 16px;font-family:${FONT};font-size:15px;line-height:24px;color:${COLORS.text}">
${body}
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${COLORS.muted}">
${footer.map((line) => `<p style="margin:0 0 4px">${escape(line)}</p>`).join('\n')}
<p style="margin:0"><a href="${escape(options.webUrl)}" style="color:${COLORS.muted}">${escape(site)}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
  const text = `${message.text.trimEnd()}\n\n--\n${footer.join('\n')}\n${options.webUrl}\n`;
  return { ...message, html, text };
}
