import type { CandidateApplication } from '@loumybox/shared';
import { formatCents, formatDate } from './format';

export type StepState = 'done' | 'current' | 'todo';
export type TrackStep = { title: string; detail: string; state: StepState };

/** Moyen de paiement choisi, dans la phrase « Chèque de 130 € et code d'accès ». */
export const PAYMENT_NOUN: Record<CandidateApplication['paymentPreference'], string> = {
  CHECK: 'Chèque',
  TRANSFER: 'Virement',
  CASH: 'Paiement en espèces',
};

/** Paiement choisi, dans « paiement par chèque ». */
export const PAYMENT_BY: Record<CandidateApplication['paymentPreference'], string> = {
  CHECK: 'paiement par chèque',
  TRANSFER: 'paiement par virement',
  CASH: 'paiement en espèces',
};

/** Loyer du premier mois et dépôt de garantie, réglés à l'entrée. */
export const dueAtEntry = (a: Pick<CandidateApplication, 'unit' | 'lease'>) =>
  (a.lease?.monthlyRentCents ?? a.unit.monthlyRentCents) +
  (a.lease?.depositCents ?? a.unit.depositCents);

/** Une date du calendrier (« 2027-01-04 ») lue à midi pour ne pas changer de jour. */
const day = (value: string) => formatDate(`${value.slice(0, 10)}T12:00:00Z`);

const CLOSED: Partial<Record<CandidateApplication['status'], string>> = {
  REJECTED: 'Demande refusée',
  CANCELLED: 'Demande annulée',
  EXPIRED: 'Demande expirée',
};

/** Étapes du suivi d'une demande, de l'envoi au code d'accès (maquettes E / 07 et 08). */
export function trackSteps(a: CandidateApplication): TrackStep[] {
  const sent: TrackStep = {
    title: 'Demande envoyée',
    detail: formatDate(a.createdAt),
    state: 'done',
  };
  const closed = CLOSED[a.status];
  if (closed) {
    return [
      sent,
      { title: closed, detail: a.decidedAt ? formatDate(a.decidedAt) : '', state: 'done' },
    ];
  }
  const lease = a.lease;
  const signed = Boolean(lease?.signedAt);
  const paid = Boolean(lease?.firstPaymentReceived);
  const payment: TrackStep = {
    title: `${PAYMENT_NOUN[a.paymentPreference]} de ${formatCents(dueAtEntry(a))} et code d’accès`,
    detail: paid ? 'Paiement reçu' : 'Le code arrive dès réception du premier paiement',
    state: paid ? 'done' : signed ? 'current' : 'todo',
  };
  if (a.status === 'PENDING') {
    return [
      sent,
      {
        title: 'Réponse du propriétaire',
        detail: a.expiresAt ? `Avant le ${formatDate(a.expiresAt)}` : 'En attente',
        state: 'current',
      },
      { title: 'Signature du bail', detail: 'Après acceptation', state: 'todo' },
      payment,
    ];
  }
  return [
    sent,
    {
      title: 'Demande acceptée',
      detail: a.decidedAt ? formatDate(a.decidedAt) : '',
      state: 'done',
    },
    {
      title: 'Signature du bail',
      detail:
        signed && lease?.signedAt ? `Signé le ${formatDate(lease.signedAt)}` : 'À faire maintenant',
      state: signed ? 'done' : 'current',
    },
    payment,
  ];
}

/** Ce que le candidat peut faire maintenant sur sa demande. */
export function candidateActions(a: CandidateApplication) {
  const unsignedDraft = a.lease?.status === 'DRAFT' && !a.lease.signedAt;
  return {
    sign: a.status === 'ACCEPTED' && unsignedDraft,
    // L'API annule une demande en attente, ou acceptée tant que le bail n'est ni signé ni payé.
    cancel: a.status === 'PENDING' || (a.status === 'ACCEPTED' && unsignedDraft),
  };
}

/** La demande à montrer d'abord : la plus récente encore en cours, sinon la plus récente. */
export function mainApplication(items: CandidateApplication[]) {
  return items.find((a) => a.status === 'PENDING' || a.status === 'ACCEPTED') ?? items[0] ?? null;
}

/** « Lucas Moreau » → « LM ». */
export const initials = (firstName: string, lastName: string) =>
  `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();

export { day as calendarDay };

export type DocumentState = 'missing' | 'pending' | 'validated' | 'requested';

/** Chaque pièce demandée par le site, avec la pièce déposée et la demande ouverte éventuelles. */
export function documentRows(a: Pick<CandidateApplication, 'documents'>) {
  return a.documents.asked.map((asked) => {
    const doc = a.documents.items.find((d) => d.type === asked.type) ?? null;
    const request =
      a.documents.requests.find((r) => r.documentType === asked.type && r.status === 'OPEN') ??
      null;
    const state: DocumentState = request
      ? 'requested'
      : !doc || doc.reviewStatus === 'REJECTED'
        ? 'missing'
        : doc.reviewStatus === 'VALIDATED'
          ? 'validated'
          : 'pending';
    return { ...asked, doc, request, state };
  });
}

/** Pièces exigées avant la décision et pas encore envoyées (ou à renvoyer). */
export const missingRequired = (a: Pick<CandidateApplication, 'documents'>) =>
  documentRows(a).filter((r) => r.isRequired && (r.state === 'missing' || r.state === 'requested'));

/** Les pièces se déposent tant que la demande est en attente ou acceptée. */
export const canSendDocuments = (a: Pick<CandidateApplication, 'status'>) =>
  a.status === 'PENDING' || a.status === 'ACCEPTED';
