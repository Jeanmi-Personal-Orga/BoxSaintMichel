import type { CandidateDocumentType, DocumentRequirement } from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import { closeApplication } from './lifecycle.ts';

type Db = PrismaClient | Prisma.TransactionClient;

const ORDER: CandidateDocumentType[] = [
  'ID_DOCUMENT',
  'PROOF_OF_ADDRESS',
  'INSURANCE_CERTIFICATE',
  'KBIS',
];

/** Délai pour renvoyer une pièce redemandée, après quoi la demande est annulée. */
export const DOCUMENT_REQUEST_DAYS = 7;

/**
 * Pièces demandées par un site : la pièce d'identité, toujours exigée, puis celles que le
 * propriétaire a choisies. Le RIB, refusé pendant la bêta, n'en fait jamais partie.
 */
export async function askedDocuments(db: Db, siteId: string): Promise<DocumentRequirement[]> {
  const rows = await db.siteDocumentRequirement.findMany({
    where: { siteId, type: { in: ['PROOF_OF_ADDRESS', 'INSURANCE_CERTIFICATE', 'KBIS'] } },
    select: { type: true, isRequired: true },
  });
  const asked: DocumentRequirement[] = [
    { type: 'ID_DOCUMENT', isRequired: true },
    ...rows.map((r) => ({ type: r.type as CandidateDocumentType, isRequired: r.isRequired })),
  ];
  return asked.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
}

/**
 * Tâche planifiée (chaque jour, 3 h) : pièce redemandée sans réponse au bout de 7 jours. La
 * demande de pièce passe en EXPIRED, la demande de location est annulée et le box redevient libre.
 */
export async function expireDocumentRequests(prisma: PrismaClient, now = new Date()) {
  const overdue = await prisma.documentRequest.findMany({
    where: { status: 'OPEN', dueAt: { lte: now } },
    select: { id: true, application: { select: { id: true, unitId: true } } },
  });
  let cancelled = 0;
  for (const request of overdue) {
    const closed = await prisma.$transaction(async (tx) => {
      await tx.documentRequest.update({ where: { id: request.id }, data: { status: 'EXPIRED' } });
      return closeApplication(tx, request.application, 'CANCELLED', null, now);
    });
    if (closed) cancelled++;
  }
  return cancelled;
}
