import { describe, expect, it } from 'vitest';
import { remindedLabel, remindedRecently } from './payments';

const at = (iso: string | null) => ({ lastReminderAt: iso });

describe('relance manuelle', () => {
  const now = new Date('2026-12-11T09:00:00Z'); // 10 h à Paris

  it('possible sans relance, ou 24 heures après la dernière', () => {
    expect(remindedRecently(at(null), now)).toBe(false);
    expect(remindedRecently(at('2026-12-10T09:00:00Z'), now)).toBe(false);
    expect(remindedRecently(at('2026-12-10T09:00:01Z'), now)).toBe(true);
  });

  it('libellé en dates de Paris : hier soir reste « hier »', () => {
    expect(remindedLabel(at(null), now)).toBeNull();
    expect(remindedLabel(at('2026-12-11T06:00:00Z'), now)).toBe('Relancé aujourd’hui');
    // 23 h 30 UTC le 10 : déjà le 11 à Paris.
    expect(remindedLabel(at('2026-12-10T23:30:00Z'), now)).toBe('Relancé aujourd’hui');
    expect(remindedLabel(at('2026-12-10T20:00:00Z'), now)).toBe('Relancé hier');
  });
});
