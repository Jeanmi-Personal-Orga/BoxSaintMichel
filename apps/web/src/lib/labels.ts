import type { ApplicationStatus, PaymentPreference } from '@loumybox/shared';
import type { StatusTone } from '@/components/app/status-badge';

export type Status = { tone: StatusTone; label: string };

/** Demandes : en attente (jaune), acceptée (vert), refusée/annulée/expirée (gris). */
export const APPLICATION_STATUS: Record<ApplicationStatus, Status> = {
  PENDING: { tone: 'attente', label: 'En attente' },
  ACCEPTED: { tone: 'libre', label: 'Acceptée' },
  REJECTED: { tone: 'occupe', label: 'Refusée' },
  CANCELLED: { tone: 'occupe', label: 'Annulée' },
  EXPIRED: { tone: 'occupe', label: 'Expirée' },
};

export const LEASE_STATUS: Record<'DRAFT' | 'ACTIVE' | 'ENDED', Status> = {
  DRAFT: { tone: 'attente', label: 'En préparation' },
  ACTIVE: { tone: 'libre', label: 'En cours' },
  ENDED: { tone: 'occupe', label: 'Terminé' },
};

/** Libellés des maquettes (suivi des paiements) : « En attente », « En retard ». */
export const PAYMENT_STATUS: Record<'PENDING' | 'PARTIAL' | 'PAID' | 'LATE', Status> = {
  PENDING: { tone: 'attente', label: 'En attente' },
  PARTIAL: { tone: 'attente', label: 'Payé en partie' },
  PAID: { tone: 'libre', label: 'Payé' },
  LATE: { tone: 'impaye', label: 'En retard' },
};

export const REVIEW_STATUS: Record<'PENDING' | 'VALIDATED' | 'REJECTED', Status> = {
  PENDING: { tone: 'attente', label: 'À vérifier' },
  VALIDATED: { tone: 'libre', label: 'Validée' },
  REJECTED: { tone: 'impaye', label: 'À renvoyer' },
};

export const PAYMENT_PREFERENCES: Record<PaymentPreference, string> = {
  TRANSFER: 'Virement',
  CHECK: 'Chèque',
  CASH: 'Espèces',
};

export const PAYMENT_METHODS: Record<'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT', string> = {
  ...PAYMENT_PREFERENCES,
  DIRECT_DEBIT: 'Prélèvement',
};

export const fullName = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`;
