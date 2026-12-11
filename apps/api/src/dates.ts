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

/** Décalage de Paris sur UTC à un instant donné, en minutes (60 en hiver, 120 en été). */
function parisOffsetMinutes(at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: PARIS,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  );
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** Instant d'une heure de Paris : `parisDateTime('2026-12-12', '10:00')`. */
export function parisDateTime(day: string, time: string): Date {
  const guess = new Date(`${day}T${time}:00.000Z`);
  const first = new Date(guess.getTime() - parisOffsetMinutes(guess) * 60000);
  // Second passage : juste après un changement d'heure, le décalage n'est plus le même.
  return new Date(guess.getTime() - parisOffsetMinutes(first) * 60000);
}

/** Jour de la semaine à Paris, de 1 (lundi) à 7 (dimanche). */
export function parisWeekday(day: string): number {
  const d = new Date(`${day}T12:00:00.000Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Jour (AAAA-MM-JJ) décalé de `n` jours. */
export const addDays = (day: string, n: number) =>
  new Date(new Date(`${day}T12:00:00.000Z`).getTime() + n * 864e5).toISOString().slice(0, 10);

/** « 10 h », « 14 h 30 » à Paris (charte : 24 heures, « h »). */
export function formatHour(date: Date) {
  const [h, m] = new Intl.DateTimeFormat('fr-FR', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: PARIS,
  })
    .format(date)
    .split(':');
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

/** « lundi 14 décembre » à Paris. */
export const formatVisitDay = (date: Date) =>
  new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PARIS,
  }).format(date);

/** « lundi 14 décembre à 10 h 40 » à Paris. */
export const formatVisitTime = (date: Date) => `${formatVisitDay(date)} à ${formatHour(date)}`;
