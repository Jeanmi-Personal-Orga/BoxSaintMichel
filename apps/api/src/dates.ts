const PARIS = 'Europe/Paris';

/** Date du jour à Paris, à minuit UTC : la forme des colonnes `@db.Date`. */
export function parisToday(now = new Date()): Date {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: PARIS }).format(now);
  return new Date(`${day}T00:00:00.000Z`);
}

/** Heure (0 à 23) et jour (AAAA-MM-JJ) à Paris. */
export function parisClock(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: PARIS,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

/** « 16 décembre » : format des dates de la charte éditoriale. */
export const formatDayMonth = (date: Date) =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: PARIS }).format(date);
