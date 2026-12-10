import type { Prisma, PrismaClient } from '@prisma/client';
import { parisToday } from '../dates.ts';

/** Pièces du locataire : supprimées 3 mois après la fin du bail (modèle de données, règle 11). */
export const DOCUMENTS_KEPT_MONTHS = 3;

/** Colonne `@db.Date` depuis « AAAA-MM-JJ ». */
export const toDay = (value: string) => new Date(`${value}T00:00:00.000Z`);

/** Premier jour du mois d'une date (colonne `period` des échéances). */
export const monthOf = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

export function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

/**
 * Verrouille le box jusqu'à la fin de la transaction : deux requêtes qui créent un bail sur le
 * même box passent l'une après l'autre, la seconde voit le bail de la première.
 */
export async function lockUnit(tx: Prisma.TransactionClient, unitId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Unit" WHERE "id" = ${unitId} FOR UPDATE`;
}

/**
 * Statut du box déduit de ses baux et demandes (modèle de données) : occupé avec un bail actif,
 * en attente avec un bail brouillon ou une demande en attente, libre sinon.
 */
export async function syncUnitStatus(tx: Prisma.TransactionClient, unitId: string) {
  const unit = await tx.unit.findUniqueOrThrow({
    where: { id: unitId },
    select: {
      leases: { where: { status: { in: ['DRAFT', 'ACTIVE'] } }, select: { status: true } },
      _count: { select: { applications: { where: { status: 'PENDING' } } } },
    },
  });
  const status = unit.leases.some((l) => l.status === 'ACTIVE')
    ? 'OCCUPIED'
    : unit.leases.length > 0 || unit._count.applications > 0
      ? 'PENDING'
      : 'FREE';
  await tx.unit.update({ where: { id: unitId }, data: { status } });
  return status;
}

/**
 * Premières échéances d'un bail activé (document Paiements) : dépôt de garantie, s'il y en a un,
 * et loyer du premier mois, tous deux dus à la date de début.
 */
export function firstPayments(lease: {
  id: string;
  startDate: Date;
  monthlyRentCents: number;
  depositCents: number;
}): Prisma.PaymentCreateManyInput[] {
  const due = { leaseId: lease.id, dueDate: lease.startDate };
  return [
    ...(lease.depositCents > 0
      ? [{ ...due, kind: 'DEPOSIT' as const, amountDueCents: lease.depositCents }]
      : []),
    {
      ...due,
      kind: 'RENT' as const,
      period: monthOf(lease.startDate),
      amountDueCents: lease.monthlyRentCents,
    },
  ];
}

/**
 * Termine un bail actif à sa date de fin : ENDED, box libéré, pièces des demandes du locataire
 * pour ce box programmées pour suppression 3 mois après la fin.
 */
export async function closeLease(
  tx: Prisma.TransactionClient,
  lease: { id: string; unitId: string; tenantId: string },
  endDate: Date,
) {
  const { count } = await tx.lease.updateMany({
    where: { id: lease.id, status: 'ACTIVE' },
    data: { status: 'ENDED', endDate },
  });
  if (count === 0) return false;
  await syncUnitStatus(tx, lease.unitId);
  await tx.document.updateMany({
    where: {
      application: { tenantId: lease.tenantId, unitId: lease.unitId },
      deleteAfter: null,
    },
    data: { deleteAfter: addMonths(endDate, DOCUMENTS_KEPT_MONTHS) },
  });
  return true;
}

/** Tâche planifiée (chaque jour, 3 h) : baux arrivés à leur date de fin → ENDED, box libres. */
export async function endDueLeases(prisma: PrismaClient, now = new Date()) {
  const due = await prisma.lease.findMany({
    where: { status: 'ACTIVE', endDate: { lte: parisToday(now) } },
    select: { id: true, unitId: true, tenantId: true, endDate: true },
  });
  let ended = 0;
  for (const lease of due) {
    if (await prisma.$transaction((tx) => closeLease(tx, lease, lease.endDate!))) ended++;
  }
  return ended;
}
