import { formatHour, formatVisitDay, formatVisitTime } from '../dates.ts';
import { mail as baseMail, withCompany } from './applications.ts';

// Emails des visites (parcours F et G). Pas de SMS pendant la bêta.

/** `companyName` : email au visiteur, envoyé au nom de la société. */
type VisitMail = {
  to: string;
  startsAt: Date;
  siteName: string;
  link: string;
  companyName?: string;
};

const mail = (
  input: VisitMail,
  ...rest: Parameters<typeof baseMail> extends [string, ...infer R] ? R : never
) =>
  input.companyName
    ? withCompany(input.companyName, baseMail(input.to, ...rest))
    : baseMail(input.to, ...rest);

/** Propriétaire et gestionnaire : une visite est demandée (ou réservée sans confirmation). */
export function visitRequestedEmail(
  input: VisitMail & { visitorName: string; toConfirm: boolean },
) {
  const when = formatVisitTime(input.startsAt);
  return mail(
    input,
    input.toConfirm ? `Demande de visite le ${when}` : `Visite réservée le ${when}`,
    [
      `${input.visitorName} ${input.toConfirm ? 'demande à visiter' : 'a réservé une visite de'} ${input.siteName} le ${when}.`,
      ...(input.toConfirm ? ['Confirmez le créneau ou proposez-en un autre.'] : []),
    ],
    { label: 'Voir la visite', url: input.link },
  );
}

/** Visiteur : sa demande est envoyée, le propriétaire va confirmer. */
export function visitRequestSentEmail(input: VisitMail) {
  const when = formatVisitTime(input.startsAt);
  return mail(
    input,
    'Votre demande de visite est envoyée',
    [
      `Vous demandez à visiter ${input.siteName} le ${when}.`,
      'Le propriétaire vous confirmera la visite, ou vous proposera un autre créneau.',
    ],
    { label: 'Voir ma visite', url: input.link },
  );
}

/** Visiteur : visite confirmée, avec l'adresse et les consignes. */
export function visitConfirmedEmail(
  input: VisitMail & { address: string; instructions: string | null },
) {
  const when = formatVisitTime(input.startsAt);
  return mail(
    input,
    `Visite confirmée le ${when}`,
    [
      `Votre visite de ${input.siteName} est confirmée le ${when}.`,
      `Adresse : ${input.address}.`,
      ...(input.instructions ? [`Consignes : ${input.instructions}`] : []),
      'Un rappel vous sera envoyé la veille.',
    ],
    { label: 'Voir ma visite', url: input.link },
  );
}

/** Visiteur : le propriétaire propose un autre créneau. */
export function visitRescheduledEmail(input: VisitMail & { message: string | null }) {
  const when = formatVisitTime(input.startsAt);
  return mail(
    input,
    'Un autre créneau vous est proposé',
    [
      `Le propriétaire vous propose de visiter ${input.siteName} le ${when}.`,
      ...(input.message ? [`Son message : « ${input.message} »`] : []),
      'Acceptez ce créneau depuis votre espace, ou annulez la visite et choisissez-en un autre.',
    ],
    { label: 'Voir le créneau proposé', url: input.link },
  );
}

/** Propriétaire : le visiteur accepte le créneau proposé. */
export function visitSlotAcceptedEmail(input: VisitMail & { visitorName: string }) {
  const when = formatVisitTime(input.startsAt);
  return mail(
    input,
    `Visite confirmée le ${when}`,
    [`${input.visitorName} accepte le créneau proposé : visite de ${input.siteName} le ${when}.`],
    { label: 'Voir la visite', url: input.link },
  );
}

/**
 * L'autre partie : la visite est annulée. Le visiteur reçoit le lien pour reprendre un créneau,
 * le propriétaire celui de la liste des visites.
 */
export function visitCancelledEmail(
  input: VisitMail & { by: string; message: string | null; linkLabel: string },
) {
  return mail(
    input,
    `Visite du ${formatVisitDay(input.startsAt)} annulée`,
    [
      `${input.by} a annulé la visite de ${input.siteName} prévue le ${formatVisitTime(input.startsAt)}.`,
      ...(input.message ? [`Message : « ${input.message} »`] : []),
    ],
    { label: input.linkLabel, url: input.link },
  );
}

/** Visiteur, la veille à 18 h. */
export function visitReminderEmail(
  input: VisitMail & { address: string; instructions: string | null },
) {
  return mail(
    input,
    `Rappel : visite demain à ${formatHour(input.startsAt)}`,
    [
      `Votre visite de ${input.siteName} a lieu demain, ${formatVisitTime(input.startsAt)}.`,
      `Adresse : ${input.address}.`,
      ...(input.instructions ? [`Consignes : ${input.instructions}`] : []),
      'Un empêchement ? Annulez la visite depuis votre espace.',
    ],
    { label: 'Voir ma visite', url: input.link },
  );
}
