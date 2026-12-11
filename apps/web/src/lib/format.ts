const PARIS = 'Europe/Paris';

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const wholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** 8500 → « 85 € » ; 8550 → « 85,50 € » (montants en centimes). */
export const formatCents = (cents: number) =>
  (cents % 100 === 0 ? wholeEuros : euros).format(cents / 100);

/** « 16 décembre 2026 » (charte éditoriale). */
export const formatDate = (value: string | Date) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: PARIS }).format(new Date(value));

/** « 16/12/2026 », pour les tableaux. */
export const formatShortDate = (value: string | Date) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS }).format(new Date(value));

/**
 * « décembre 2026 » : mois d'une échéance. L'API envoie le 1er du mois à minuit UTC (date sans
 * heure) ; on le lit donc en UTC pour ne jamais glisser au mois précédent.
 */
export const formatMonth = (value: string | Date) =>
  new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(value),
  );

/**
 * Délai avant une échéance, pour une demande qui expire : « aujourd'hui », « demain »,
 * « dans 3 jours ». Les jours sont comptés en dates de Paris, pas par tranches de 24 h.
 */
export function timeLeft(until: string | Date, now: Date = new Date()) {
  const day = (d: Date) => {
    const [y, m, dd] = new Intl.DateTimeFormat('en-CA', { timeZone: PARIS })
      .format(d)
      .split('-')
      .map(Number);
    return Date.UTC(y!, m! - 1, dd!) / 86_400_000;
  };
  const days = day(new Date(until)) - day(now);
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  return `dans ${days} jours`;
}

/** Date du jour à Paris, au format des champs date et de l'API : « 2026-12-10 ». */
export const parisToday = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: PARIS }).format(now);

/** Date sans heure de l'API (« 2026-12-10T00:00:00.000Z ») → valeur d'un champ date. */
export const dayInput = (value: string | null) => (value ? value.slice(0, 10) : '');

/** Mois en cours à Paris (AAAA-MM), mois par défaut du suivi des paiements. */
export const parisMonth = (now: Date = new Date()) => parisToday(now).slice(0, 7);

/** « 2026-12 » + 1 → « 2027-01 ». */
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

/** « 2026-12 » → « Décembre 2026 » (en tête de phrase). */
export function monthTitle(month: string) {
  const label = formatMonth(`${month}-01T00:00:00.000Z`);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Jours de retard depuis la date d'échéance, en dates de Paris (0 le jour même). */
export function daysLate(dueDate: string, now: Date = new Date()) {
  const today = Date.parse(`${parisToday(now)}T00:00:00.000Z`);
  return Math.max(0, Math.round((today - Date.parse(dueDate)) / 86_400_000));
}
