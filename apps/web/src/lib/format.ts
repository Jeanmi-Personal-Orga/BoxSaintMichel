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
