import { describe, expect, it } from 'vitest';
import { leasesOwingRent, rentDueDate } from './monthly.ts';

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('échéances mensuelles', () => {
  it('fixe la date au jour de paiement du bail', () => {
    expect(rentDueDate(day('2027-01-01'), 5)).toEqual(day('2027-01-05'));
    expect(rentDueDate(day('2027-02-01'), 28)).toEqual(day('2027-02-28'));
    expect(rentDueDate(day('2026-12-01'), 1)).toEqual(day('2026-12-01'));
  });

  it('retient les baux actifs commencés au plus tard ce mois-là et pas terminés au 1er', () => {
    expect(leasesOwingRent(day('2027-01-01'))).toEqual({
      status: 'ACTIVE',
      startDate: { lt: day('2027-02-01') },
      OR: [{ endDate: null }, { endDate: { gt: day('2027-01-01') } }],
    });
  });
});
