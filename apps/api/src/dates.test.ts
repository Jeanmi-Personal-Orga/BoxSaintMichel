import { describe, expect, it } from 'vitest';
import { formatDayMonth, parisClock, parisToday } from './dates.ts';

describe('dates à Paris', () => {
  it('donne le jour de Paris, pas celui d’UTC', () => {
    // 23 h 30 UTC le 31 décembre = 0 h 30 le 1er janvier à Paris (UTC+1 en hiver).
    expect(parisToday(new Date('2026-12-31T23:30:00Z')).toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
    expect(parisClock(new Date('2026-12-31T23:30:00Z'))).toEqual({ day: '2027-01-01', hour: 0 });
    // Heure d'été : 1 h UTC = 3 h à Paris.
    expect(parisClock(new Date('2026-07-01T01:00:00Z')).hour).toBe(3);
  });

  it('formate « 16 décembre »', () => {
    expect(formatDayMonth(new Date('2026-12-16T10:00:00Z'))).toBe('16 décembre');
  });
});
