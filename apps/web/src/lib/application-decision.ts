import type { ApplicationDetail } from '@loumybox/shared';

/**
 * Ce qui empêche d'accepter une demande, comme l'API le vérifie : une pièce exigée qui manque
 * (la pièce d'identité toujours) ou une pièce reçue mais pas encore validée.
 */
export function acceptBlockers(d: Pick<ApplicationDetail, 'askedDocuments' | 'documents'>) {
  const received = new Set<string>(d.documents.map((doc) => doc.type));
  return {
    missing: d.askedDocuments
      .filter((a) => a.isRequired && !received.has(a.type))
      .map((a) => a.type),
    toReview: d.documents.filter((doc) => doc.reviewStatus !== 'VALIDATED').length,
  };
}
