import type { CandidateApplication } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import {
  candidateActions,
  documentRows,
  dueAtEntry,
  mainApplication,
  missingRequired,
  trackSteps,
} from './candidate';

const base: CandidateApplication = {
  id: 'a1',
  status: 'PENDING',
  mode: 'REQUEST',
  desiredStartDate: '2027-01-04',
  usage: null,
  createdAt: '2026-12-06T10:00:00Z',
  decidedAt: null,
  expiresAt: '2026-12-13T10:00:00Z',
  paymentPreference: 'CHECK',
  tenant: { firstName: 'Lucas', lastName: 'Moreau' },
  unit: {
    id: 'u1',
    reference: 'B18',
    areaM2: 5,
    monthlyRentCents: 6500,
    depositCents: 6500,
    site: { name: 'Box Saint-Michel', address: '3 avenue Saint-Michel', publicSlug: 'bsm' },
  },
  company: {
    name: 'CFVSCI',
    contact: { name: 'Julien Marchand', email: 'cfvsci@example.test' },
    bank: null,
  },
  documents: {
    asked: [{ type: 'ID_DOCUMENT', isRequired: true }],
    consentAt: null,
    items: [],
    requests: [],
  },
  lease: null,
};
const lease = {
  id: 'l1',
  status: 'DRAFT' as const,
  startDate: '2027-01-04',
  monthlyRentCents: 6500,
  depositCents: 6500,
  paymentDay: 5,
  paymentReference: 'B18-X',
  signatureMode: 'PAPER' as const,
  signedAt: null,
  firstPaymentReceived: false,
  accessCode: null,
};
const accepted = { ...base, status: 'ACCEPTED' as const, decidedAt: '2026-12-07T09:00:00Z', lease };
const states = (a: CandidateApplication) => trackSteps(a).map((s) => s.state);

describe('suivi de la demande', () => {
  it('en attente : réponse attendue avant l’expiration', () => {
    const steps = trackSteps(base);
    expect(states(base)).toEqual(['done', 'current', 'todo', 'todo']);
    expect(steps[1]!.detail).toBe('Avant le 13 décembre 2026');
    expect(steps[3]!.title).toMatch(/^Chèque de 130\s€ et code d’accès$/);
    expect(dueAtEntry(base)).toBe(13000);
    expect(candidateActions(base)).toEqual({ sign: false, cancel: true });
  });

  it('acceptée : la signature est à faire, la demande s’annule encore', () => {
    expect(trackSteps(accepted)[1]!.title).toBe('Demande acceptée');
    expect(states(accepted)).toEqual(['done', 'done', 'current', 'todo']);
    expect(candidateActions(accepted)).toEqual({ sign: true, cancel: true });
  });

  it('bail signé, puis premier paiement reçu', () => {
    const signed = { ...accepted, lease: { ...lease, signedAt: '2026-12-08T09:00:00Z' } };
    expect(states(signed)).toEqual(['done', 'done', 'done', 'current']);
    expect(trackSteps(signed)[2]!.detail).toBe('Signé le 8 décembre 2026');
    expect(candidateActions(signed)).toEqual({ sign: false, cancel: false });
    const paid = {
      ...signed,
      lease: { ...signed.lease, status: 'ACTIVE' as const, firstPaymentReceived: true },
    };
    expect(states(paid)).toEqual(['done', 'done', 'done', 'done']);
  });

  it('refusée : deux étapes seulement, sans action', () => {
    const rejected = { ...base, status: 'REJECTED' as const, decidedAt: '2026-12-07T09:00:00Z' };
    expect(trackSteps(rejected).map((s) => s.title)).toEqual([
      'Demande envoyée',
      'Demande refusée',
    ]);
    expect(candidateActions(rejected)).toEqual({ sign: false, cancel: false });
  });

  it('montre d’abord la demande en cours', () => {
    const old = { ...base, id: 'old', status: 'EXPIRED' as const };
    expect(mainApplication([old, accepted])?.id).toBe('a1');
    expect(mainApplication([old])?.id).toBe('old');
    expect(mainApplication([])).toBeNull();
  });
});

describe('pièces du candidat', () => {
  const asked = [
    { type: 'ID_DOCUMENT' as const, isRequired: true },
    { type: 'PROOF_OF_ADDRESS' as const, isRequired: true },
    { type: 'INSURANCE_CERTIFICATE' as const, isRequired: false },
  ];
  const doc = (
    type: 'ID_DOCUMENT' | 'PROOF_OF_ADDRESS',
    reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED',
  ) => ({
    id: type,
    type,
    reviewStatus,
    validUntil: null,
    mimeType: 'application/pdf',
    sizeBytes: 1000,
    createdAt: '2026-12-06T10:00:00Z',
  });

  it('une ligne par pièce demandée, avec son état', () => {
    const a = {
      documents: {
        asked,
        consentAt: '2026-12-06T10:00:00Z',
        items: [doc('ID_DOCUMENT', 'VALIDATED'), doc('PROOF_OF_ADDRESS', 'PENDING')],
        requests: [],
      },
    };
    expect(documentRows(a).map((r) => r.state)).toEqual(['validated', 'pending', 'missing']);
    // L'assurance, attendue avant l'entrée seulement, ne bloque pas la décision.
    expect(missingRequired(a)).toEqual([]);
  });

  it('une pièce redemandée ou refusée est à renvoyer', () => {
    const a = {
      documents: {
        asked,
        consentAt: null,
        items: [doc('PROOF_OF_ADDRESS', 'REJECTED')],
        requests: [
          {
            id: 'r1',
            documentType: 'PROOF_OF_ADDRESS' as const,
            reason: 'ILLEGIBLE' as const,
            message: null,
            dueAt: '2026-12-13T10:00:00Z',
            status: 'OPEN' as const,
          },
        ],
      },
    };
    expect(documentRows(a).map((r) => r.state)).toEqual(['missing', 'requested', 'missing']);
    expect(missingRequired(a).map((r) => r.type)).toEqual(['ID_DOCUMENT', 'PROOF_OF_ADDRESS']);
  });
});
