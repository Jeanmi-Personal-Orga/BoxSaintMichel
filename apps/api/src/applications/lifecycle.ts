import { APPLICATION_TTL_DAYS } from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';

const DAY = 24 * 60 * 60 * 1000;
/** Pièces d'une demande refusée, annulée ou expirée : supprimées 30 jours après (règle 11). */
export const DOCUMENTS_KEPT_DAYS = 30;

/** Échéance d'une nouvelle demande : 7 jours après son envoi. */
export const applicationExpiresAt = (createdAt: Date) =>
  new Date(createdAt.getTime() + APPLICATION_TTL_DAYS * DAY);

/** Demandes encore ouvertes à la décision : en attente et pas encore expirées. */
export const openApplication = (now = new Date()) => ({
  status: 'PENDING' as const,
  expiresAt: { gt: now },
});

/**
 * Pièce redemandée : la demande ne doit pas expirer avant le délai laissé au candidat pour la
 * renvoyer (W15). L'échéance n'est que repoussée, jamais avancée.
 */
export async function extendApplicationUntil(
  tx: Prisma.TransactionClient,
  applicationId: string,
  until: Date,
) {
  await tx.application.updateMany({
    where: { id: applicationId, expiresAt: { lt: until } },
    data: { expiresAt: until },
  });
}

/**
 * Remet le box en libre s'il n'a plus de demande en attente ni de bail brouillon ou actif
 * (modèle de données : le statut se déduit des demandes et des baux).
 */
export async function releaseUnitIfIdle(tx: Prisma.TransactionClient, unitId: string) {
  await tx.unit.updateMany({
    where: {
      id: unitId,
      status: 'PENDING',
      applications: { none: { status: 'PENDING' } },
      leases: { none: { status: { in: ['DRAFT', 'ACTIVE'] } } },
    },
    data: { status: 'FREE' },
  });
}

/** Programme la suppression des pièces d'une demande close. */
export async function scheduleDocumentDeletion(
  tx: Prisma.TransactionClient,
  applicationId: string,
  now = new Date(),
) {
  await tx.document.updateMany({
    where: { applicationId, deleteAfter: null },
    data: { deleteAfter: new Date(now.getTime() + DOCUMENTS_KEPT_DAYS * DAY) },
  });
}

/**
 * Ferme une demande en attente (refus, annulation, expiration) : statut, box remis en libre,
 * pièces programmées pour suppression. Renvoie false si elle n'était plus en attente.
 */
export async function closeApplication(
  tx: Prisma.TransactionClient,
  application: { id: string; unitId: string },
  status: 'REJECTED' | 'CANCELLED' | 'EXPIRED',
  decidedById: string | null = null,
  now = new Date(),
) {
  const { count } = await tx.application.updateMany({
    where: { id: application.id, status: 'PENDING' },
    data: { status, decidedAt: now, ...(decidedById ? { decidedById } : {}) },
  });
  if (count === 0) return false;
  await releaseUnitIfIdle(tx, application.unitId);
  await scheduleDocumentDeletion(tx, application.id, now);
  return true;
}

/**
 * Tâche planifiée (chaque jour, 3 h) : demandes sans décision à leur échéance → EXPIRED. Sept
 * jours après l'envoi, ou plus tard si une pièce a été redemandée.
 */
export async function expireApplications(prisma: PrismaClient, now = new Date()) {
  const stale = await prisma.application.findMany({
    where: { status: 'PENDING', expiresAt: { lte: now } },
    select: { id: true, unitId: true },
  });
  let expired = 0;
  for (const application of stale) {
    if (
      await prisma.$transaction((tx) => closeApplication(tx, application, 'EXPIRED', null, now))
    ) {
      expired++;
    }
  }
  return expired;
}
