import { describe, expect, it } from 'vitest';
import { acceptBlockers } from './application-decision';

const doc = (type: string, reviewStatus: string) => ({ type, reviewStatus }) as never;

describe('ce qui empêche d’accepter une demande', () => {
  it('pièce exigée absente, pièce à vérifier', () => {
    expect(
      acceptBlockers({
        askedDocuments: [
          { type: 'ID_DOCUMENT', isRequired: true },
          { type: 'PROOF_OF_ADDRESS', isRequired: true },
          { type: 'INSURANCE_CERTIFICATE', isRequired: false },
        ],
        documents: [doc('PROOF_OF_ADDRESS', 'PENDING')],
      }),
    ).toEqual({ missing: ['ID_DOCUMENT'], toReview: 1 });
  });

  it('une pièce attendue avant l’entrée ne bloque pas ; tout validé : rien ne bloque', () => {
    expect(
      acceptBlockers({
        askedDocuments: [
          { type: 'ID_DOCUMENT', isRequired: true },
          { type: 'INSURANCE_CERTIFICATE', isRequired: false },
        ],
        documents: [doc('ID_DOCUMENT', 'VALIDATED')],
      }),
    ).toEqual({ missing: [], toReview: 0 });
  });
});
