import { describe, expect, it } from 'vitest';
import { companies, dayOf, monthStart, remindersDue, unpaidStatus } from './data.ts';

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('données de démonstration', () => {
  it('reprend les sites et box cités dans les documents', () => {
    const [abc, cfv] = companies;
    expect(abc.name).toBe('ABCSCI');
    expect(abc.site.name).toBe('Les Box du Moulin');
    expect(abc.site.units).toHaveLength(13);
    expect(abc.site.units.find((u) => u.reference === 'A07')?.monthlyRentCents).toBe(8500);
    expect(cfv.name).toBe('CFVSCI');
    expect(cfv.site.name).toBe('Box Saint-Michel');
    expect(cfv.site.units.find((u) => u.reference === 'B18')?.monthlyRentCents).toBe(6500);
  });
});

describe('dates des échéances', () => {
  it('calcule le premier jour du mois, y compris en changeant d’année', () => {
    expect(monthStart(d('2027-01-15'), -1)).toEqual(d('2026-12-01'));
    expect(dayOf(d('2027-02-01'), 5)).toEqual(d('2027-02-05'));
  });

  it('passe une échéance en retard le lendemain de sa date (exemple du document Paiements)', () => {
    const due = d('2027-01-05');
    expect(unpaidStatus(due, d('2027-01-05'))).toBe('PENDING');
    expect(unpaidStatus(due, d('2027-01-06'))).toBe('LATE');
  });

  it('relance à 5, 15 et 30 jours : les 10, 20 janvier et 4 février pour une échéance au 5', () => {
    const due = d('2027-01-05');
    const levels = (today: string) => remindersDue(due, d(today)).map((r) => r.level);
    expect(levels('2027-01-09')).toEqual([]);
    expect(levels('2027-01-10')).toEqual([1]);
    expect(levels('2027-01-20')).toEqual([1, 2]);
    expect(remindersDue(due, d('2027-02-04'))).toEqual([
      { level: 1, sentAt: d('2027-01-10') },
      { level: 2, sentAt: d('2027-01-20') },
      { level: 3, sentAt: d('2027-02-04') },
    ]);
  });
});
