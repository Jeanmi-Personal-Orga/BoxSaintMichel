import { SENSITIVE_DOCUMENT_TYPES, type CompanyRole } from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FileStorage } from './storage.ts';

/**
 * Documents visibles selon le rôle. L'associé ne voit ni les pièces personnelles
 * (identité, RIB, domicile), ni les pièces des candidats, qui servent à la décision, ni les
 * pièces jointes des emails, réservés à ceux qui gèrent (W18).
 */
export const visibleTo = (role: CompanyRole): Prisma.DocumentWhereInput =>
  role === 'PARTNER'
    ? { type: { notIn: [...SENSITIVE_DOCUMENT_TYPES] }, applicationId: null, emailMessageId: null }
    : {};

/**
 * Supprime des documents et leurs fichiers. Le fichier part d'abord : si la base échoue
 * ensuite, la ligne reste et la suppression se refait au prochain passage ; l'inverse
 * laisserait une pièce d'identité sur le disque sans plus aucune trace dans la base.
 */
export async function deleteDocuments(
  prisma: PrismaClient,
  storage: FileStorage,
  documents: { id: string; fileKey: string }[],
) {
  for (const d of documents) await storage.delete(d.fileKey);
  await prisma.document.deleteMany({ where: { id: { in: documents.map((d) => d.id) } } });
}

/**
 * Tâche planifiée « nettoyage RGPD » (chaque jour, 4 h) : documents dont la date `deleteAfter`
 * est passée (3 mois après la fin du bail, 30 jours après une demande close). Par lots de 200.
 */
export async function purgeExpiredDocuments(
  prisma: PrismaClient,
  storage: FileStorage,
  now = new Date(),
) {
  let deleted = 0;
  for (;;) {
    const batch = await prisma.document.findMany({
      where: { deleteAfter: { lte: now } },
      select: { id: true, fileKey: true },
      orderBy: { deleteAfter: 'asc' },
      take: 200,
    });
    if (batch.length === 0) return { deleted };
    await deleteDocuments(prisma, storage, batch);
    deleted += batch.length;
  }
}
