import type { Prisma } from '@prisma/client';

/**
 * Supprime des baux (terminés) et leurs échéances : ils bloquent sinon la suppression des box
 * (relations protégées). Les relances partent avec les échéances.
 */
export async function purgeLeases(tx: Prisma.TransactionClient, where: Prisma.LeaseWhereInput) {
  await tx.payment.deleteMany({ where: { lease: where } });
  await tx.lease.deleteMany({ where });
}
