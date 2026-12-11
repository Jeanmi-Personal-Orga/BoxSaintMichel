import { describe, expect, it } from 'vitest';
import { paymentStatus } from './status.ts';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const rent = (amountPaidCents: number) => ({
  amountDueCents: 8500,
  amountPaidCents,
  dueDate: d('2027-01-05'),
});

describe('statut d’une échéance', () => {
  it('à la date d’échéance, elle est encore à recevoir ; le lendemain, en retard', () => {
    expect(paymentStatus(rent(0), d('2027-01-05'))).toBe('PENDING');
    expect(paymentStatus(rent(0), d('2027-01-06'))).toBe('LATE');
  });

  it('payée en partie : PARTIAL avant l’échéance, LATE après (le reste est dû)', () => {
    expect(paymentStatus(rent(4000), d('2027-01-03'))).toBe('PARTIAL');
    expect(paymentStatus(rent(4000), d('2027-01-06'))).toBe('LATE');
  });

  it('soldée : PAID, même en retard', () => {
    expect(paymentStatus(rent(8500), d('2027-01-03'))).toBe('PAID');
    expect(paymentStatus(rent(8500), d('2027-03-01'))).toBe('PAID');
  });
});
