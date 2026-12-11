import type { DocumentType, TenantLease, TenantPayment } from '@loumybox/shared';
import { DOCUMENT_TYPE_LABELS } from '@loumybox/shared';
import { formatMonth, parisToday } from './format';
import type { Status } from './labels';

// Portail locataire (W11) : règles d'affichage, sans React.

/** Bail ouvert dans « Mon box » : celui demandé s'il est à lui, sinon le premier actif. */
export function currentLease(leases: TenantLease[], wanted: string | null) {
  return (
    leases.find((l) => l.id === wanted) ??
    leases.find((l) => l.status === 'ACTIVE') ??
    leases[0] ??
    null
  );
}

/** Le portail remplace le suivi de demande dès qu'un bail est actif. */
export const hasPortal = (leases: TenantLease[] | undefined) =>
  !!leases?.some((l) => l.status === 'ACTIVE');

/** « Loyer de décembre 2026 », « Dépôt de garantie ». */
export const paymentTitle = (p: Pick<TenantPayment, 'kind' | 'period'>) =>
  p.kind === 'DEPOSIT' ? 'Dépôt de garantie' : `Loyer de ${p.period ? formatMonth(p.period) : ''}`;

/** État vu par le locataire : « À venir » avant l'échéance, « À payer » le jour même et après. */
export function tenantPaymentStatus(
  p: Pick<TenantPayment, 'status' | 'dueDate'>,
  today = parisToday(),
): Status {
  switch (p.status) {
    case 'PAID':
      return { tone: 'libre', label: 'Payé' };
    case 'LATE':
      return { tone: 'impaye', label: 'En retard' };
    case 'PARTIAL':
      return { tone: 'attente', label: 'Payé en partie' };
    default:
      return p.dueDate.slice(0, 10) > today
        ? { tone: 'attente', label: 'À venir' }
        : { tone: 'attente', label: 'À payer' };
  }
}

/** Reste à payer sur une échéance. */
export const remaining = (p: Pick<TenantPayment, 'amountDueCents' | 'amountPaidCents'>) =>
  p.amountDueCents - p.amountPaidCents;

/** Comment payer, selon le mode choisi (aucun prélèvement pendant la bêta). */
export function howToPay(
  lease: Pick<TenantLease, 'paymentPreference' | 'paymentReference' | 'company'>,
) {
  switch (lease.paymentPreference) {
    case 'TRANSFER':
      return lease.company.bank
        ? `Virement sur le compte de ${lease.company.name}, avec la référence ${lease.paymentReference}.`
        : `Virement avec la référence ${lease.paymentReference}. Le propriétaire vous indiquera ses coordonnées bancaires.`;
    case 'CHECK':
      return `Chèque à l’ordre de ${lease.company.name}, avec la référence ${lease.paymentReference} au dos.`;
    case 'CASH':
      return 'En espèces, remis au propriétaire contre un reçu.';
  }
}

/** « FR76 •••• •••• 4821 » : IBAN masqué pour l'affichage courant. */
export function maskIban(iban: string) {
  const compact = iban.replace(/\s+/g, '');
  return `${compact.slice(0, 4)} •••• •••• ${compact.slice(-4)}`;
}

/** Titre d'un document dans « Mes documents ». */
export function documentTitle(type: DocumentType) {
  if (type === 'LEASE') return 'Bail de location';
  if (type === 'RECEIPT') return 'Quittance';
  return DOCUMENT_TYPE_LABELS[type];
}
