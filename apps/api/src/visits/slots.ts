import { addDays, parisClock, parisDateTime, parisWeekday } from '../dates.ts';

/** Réglages des visites d'un site, tels que gardés en base. */
export type VisitRules = {
  weekdays: number[];
  timeRanges: { start: string; end: string }[];
  durationMinutes: number;
  minNoticeHours: number;
};

export type Slot = { startsAt: Date; endsAt: Date };

/** Créneaux proposés sur les 14 prochains jours. */
export const SLOT_DAYS = 14;

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
};
const hhmm = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

/**
 * Créneaux libres d'un site : jours et plages de Paris découpés à la durée d'une visite, après
 * le délai minimum, sans ceux qui chevauchent une visite déjà prise (un visiteur par créneau).
 */
export function freeSlots(
  rules: VisitRules,
  taken: { startsAt: Date; endsAt: Date }[],
  now = new Date(),
  days = SLOT_DAYS,
): Slot[] {
  const earliest = now.getTime() + rules.minNoticeHours * 3600_000;
  const today = parisClock(now).day;
  const slots: Slot[] = [];
  for (let i = 0; i <= days; i++) {
    const day = addDays(today, i);
    if (!rules.weekdays.includes(parisWeekday(day))) continue;
    for (const range of rules.timeRanges) {
      const end = minutes(range.end);
      for (
        let start = minutes(range.start);
        start + rules.durationMinutes <= end;
        start += rules.durationMinutes
      ) {
        const startsAt = parisDateTime(day, hhmm(start));
        const endsAt = new Date(startsAt.getTime() + rules.durationMinutes * 60_000);
        if (startsAt.getTime() < earliest) continue;
        if (taken.some((t) => t.startsAt < endsAt && t.endsAt > startsAt)) continue;
        slots.push({ startsAt, endsAt });
      }
    }
  }
  return slots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
