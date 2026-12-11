import { describe, expect, it } from 'vitest';
import { parisDateTime } from '../dates.ts';
import { freeSlots } from './slots.ts';

const rules = {
  weekdays: [1, 3, 6],
  timeRanges: [
    { start: '10:00', end: '11:00' },
    { start: '14:00', end: '15:00' },
  ],
  durationMinutes: 20,
  minNoticeHours: 24,
};
const iso = (d: Date) => d.toISOString();

describe('créneaux de visite', () => {
  it('heure de Paris, en hiver comme en été', () => {
    expect(iso(parisDateTime('2026-12-12', '10:00'))).toBe('2026-12-12T09:00:00.000Z');
    expect(iso(parisDateTime('2027-07-03', '10:00'))).toBe('2027-07-03T08:00:00.000Z');
    expect(iso(parisDateTime('2027-03-28', '10:00'))).toBe('2027-03-28T08:00:00.000Z');
  });

  it('jours et plages découpés à la durée, après le délai minimum', () => {
    // Vendredi 11 décembre, 15 h : avec 24 h de délai, rien avant samedi 15 h, donc rien le samedi.
    const now = parisDateTime('2026-12-11', '15:00');
    const slots = freeSlots(rules, [], now, 3);
    expect(slots.map((s) => iso(s.startsAt))).toEqual([
      // Lundi 14 : trois créneaux le matin, trois l'après-midi.
      '2026-12-14T09:00:00.000Z',
      '2026-12-14T09:20:00.000Z',
      '2026-12-14T09:40:00.000Z',
      '2026-12-14T13:00:00.000Z',
      '2026-12-14T13:20:00.000Z',
      '2026-12-14T13:40:00.000Z',
    ]);
    expect(slots[0]!.endsAt.getTime() - slots[0]!.startsAt.getTime()).toBe(20 * 60_000);
  });

  it('un créneau déjà pris disparaît', () => {
    const now = parisDateTime('2026-12-11', '08:00');
    const taken = [
      {
        startsAt: parisDateTime('2026-12-12', '10:20'),
        endsAt: parisDateTime('2026-12-12', '10:40'),
      },
    ];
    const saturday = freeSlots(rules, taken, now, 1).map((s) => iso(s.startsAt));
    expect(saturday).toEqual([
      '2026-12-12T09:00:00.000Z',
      '2026-12-12T09:40:00.000Z',
      '2026-12-12T13:00:00.000Z',
      '2026-12-12T13:20:00.000Z',
      '2026-12-12T13:40:00.000Z',
    ]);
  });
});

describe('heures de la charte', () => {
  it('« 10 h », « 14 h 30 », jour en lettres', async () => {
    const { formatHour, formatVisitTime } = await import('../dates.ts');
    expect(formatHour(parisDateTime('2026-12-14', '10:00'))).toBe('10 h');
    expect(formatHour(parisDateTime('2026-12-14', '09:40'))).toBe('9 h 40');
    expect(formatVisitTime(parisDateTime('2026-12-14', '14:30'))).toBe(
      'lundi 14 décembre à 14 h 30',
    );
  });
});
