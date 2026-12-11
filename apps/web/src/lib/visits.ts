import type { VisitStatus } from '@loumybox/shared';
import type { StatusTone } from '@/components/app/status-badge';

const PARIS = 'Europe/Paris';
const part = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, ...options }).format(date);

/** « 10 h », « 14 h 30 » à Paris (charte : 24 heures, « h » ; les maquettes écrivent « 10h00 »). */
export const slotTime = (value: string | Date) => {
  const [h, m] = part(new Date(value), {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).split(':');
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`;
};

/** « 10 h – 10 h 20 ». */
export const slotRange = (start: string | Date, end: string | Date) =>
  `${slotTime(start)} – ${slotTime(end)}`;

/** « Samedi 12 décembre ». */
export const slotDay = (value: string | Date) => {
  const text = part(new Date(value), { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** « Sam. 12 déc. · 10h00 », pour une liste. */
export const slotShort = (value: string | Date) => {
  const date = new Date(value);
  const day = part(date, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${slotTime(date)}`;
};

/** Créneaux groupés par jour de Paris, dans l'ordre. */
export function slotsByDay<T extends { startsAt: string }>(slots: T[]) {
  const days = new Map<string, { key: string; weekday: string; date: string; slots: T[] }>();
  for (const slot of slots) {
    const date = new Date(slot.startsAt);
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: PARIS }).format(date);
    if (!days.has(key)) {
      const weekday = part(date, { weekday: 'short' });
      days.set(key, {
        key,
        weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
        date: part(date, { day: 'numeric', month: 'short' }),
        slots: [],
      });
    }
    days.get(key)!.slots.push(slot);
  }
  return [...days.values()];
}

export const VISIT_STATUS: Record<VisitStatus, { tone: StatusTone; label: string }> = {
  TO_CONFIRM: { tone: 'attente', label: 'À confirmer' },
  CONFIRMED: { tone: 'libre', label: 'Confirmée' },
  RESCHEDULED: { tone: 'attente', label: 'Autre créneau proposé' },
  CANCELLED: { tone: 'occupe', label: 'Annulée' },
  PAST: { tone: 'occupe', label: 'Passée' },
};

/** Une visite encore à venir, sur laquelle on peut agir. */
export const isOpenVisit = (status: VisitStatus) =>
  status === 'TO_CONFIRM' || status === 'CONFIRMED' || status === 'RESCHEDULED';

/** Heure de Paris d'un jour et d'une heure saisis (« 2026-12-14 », « 14:00 ») en ISO. */
export function parisIso(day: string, time: string) {
  const guess = new Date(`${day}T${time}:00.000Z`);
  const offset = (at: Date) => {
    const local = new Date(at.toLocaleString('en-US', { timeZone: PARIS }));
    const utc = new Date(at.toLocaleString('en-US', { timeZone: 'UTC' }));
    return local.getTime() - utc.getTime();
  };
  const first = new Date(guess.getTime() - offset(guess));
  return new Date(guess.getTime() - offset(first)).toISOString();
}
