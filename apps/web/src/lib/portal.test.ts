import type { TenantLease } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import {
  currentLease,
  hasPortal,
  howToPay,
  maskIban,
  paymentTitle,
  tenantPaymentStatus,
} from './portal';

const lease = (id: string, status: TenantLease['status']) => ({ id, status }) as TenantLease;

describe('portail locataire', () => {
  it('ouvre le bail demandé, sinon le premier actif', () => {
    const leases = [lease('a', 'DRAFT'), lease('b', 'ACTIVE'), lease('c', 'ACTIVE')];
    expect(currentLease(leases, 'c')?.id).toBe('c');
    expect(currentLease(leases, 'inconnu')?.id).toBe('b');
    expect(currentLease([], null)).toBeNull();
    expect(hasPortal(leases)).toBe(true);
    expect(hasPortal([lease('a', 'DRAFT')])).toBe(false);
  });

  it('nomme les échéances et leur état côté locataire', () => {
    expect(paymentTitle({ kind: 'RENT', period: '2027-01-01T00:00:00.000Z' })).toBe(
      'Loyer de janvier 2027',
    );
    expect(paymentTitle({ kind: 'DEPOSIT', period: null })).toBe('Dépôt de garantie');
    const due = { status: 'PENDING' as const, dueDate: '2027-01-05' };
    expect(tenantPaymentStatus(due, '2026-12-11').label).toBe('À venir');
    expect(tenantPaymentStatus(due, '2027-01-05').label).toBe('À payer');
    expect(tenantPaymentStatus({ ...due, status: 'LATE' }).label).toBe('En retard');
  });

  it('dit comment payer et masque l’IBAN', () => {
    const base = {
      paymentReference: 'LBX-A11',
      company: { name: 'ABCSCI', contact: null, bank: null },
    };
    expect(howToPay({ ...base, paymentPreference: 'CHECK' })).toBe(
      'Chèque à l’ordre de ABCSCI, avec la référence LBX-A11 au dos.',
    );
    expect(howToPay({ ...base, paymentPreference: 'TRANSFER' })).toContain('Le propriétaire vous');
    expect(maskIban('FR76 3000 6000 0112 3456 7890 189')).toBe('FR76 •••• •••• 0189');
  });
});
