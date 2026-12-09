import type { Prisma } from '@prisma/client';
import { AppError } from '../errors.ts';

/**
 * Vérifie qu'après l'opération la société garde au moins un propriétaire. Les adhésions OWNER
 * sont verrouillées (FOR UPDATE) : deux propriétaires qui se retirent en même temps ne
 * peuvent pas laisser la société sans propriétaire.
 */
export async function assertKeepsAnOwner(
  tx: Prisma.TransactionClient,
  companyId: string,
  leavingMembershipId: string,
) {
  const owners = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Membership"
    WHERE "companyId" = ${companyId} AND role = 'OWNER'
    FOR UPDATE`;
  if (owners.every((o) => o.id === leavingMembershipId)) {
    throw new AppError(
      409,
      'LAST_OWNER',
      'Une société doit garder au moins un propriétaire. Nommez-en un autre avant.',
    );
  }
}
