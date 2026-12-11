import { describe, expect, it } from 'vitest';
import { parisIso, slotDay, slotRange, slotShort, slotsByDay } from './visits';

describe('créneaux de visite', () => {
  it('heures et jours de Paris', () => {
    expect(slotRange('2026-12-12T09:00:00Z', '2026-12-12T09:20:00Z')).toBe('10 h – 10 h 20');
    expect(slotDay('2026-12-12T09:00:00Z')).toBe('Samedi 12 décembre');
    expect(slotRange('2026-12-12T13:30:00Z', '2026-12-12T13:50:00Z')).toBe('14 h 30 – 14 h 50');
    expect(slotShort('2026-12-12T09:00:00Z')).toBe('Sam. 12 déc. · 10 h');
  });

  it('groupés par jour de Paris, même tard le soir en UTC', () => {
    const days = slotsByDay([
      { startsAt: '2026-12-12T09:00:00Z' },
      { startsAt: '2026-12-12T09:20:00Z' },
      { startsAt: '2026-12-14T23:30:00Z' },
    ]);
    expect(days.map((d) => [d.key, d.weekday, d.date, d.slots.length])).toEqual([
      ['2026-12-12', 'Sam.', '12 déc.', 2],
      ['2026-12-15', 'Mar.', '15 déc.', 1],
    ]);
  });

  it('saisie d’une heure de Paris, hiver et été', () => {
    expect(parisIso('2026-12-14', '14:00')).toBe('2026-12-14T13:00:00.000Z');
    expect(parisIso('2027-07-05', '14:00')).toBe('2027-07-05T12:00:00.000Z');
  });
});
