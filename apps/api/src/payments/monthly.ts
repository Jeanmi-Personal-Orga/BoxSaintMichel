import type { Prisma, PrismaClient } from '@prisma/client';
import { parisToday } from '../dates.ts';
import { addMonths, monthOf } from '../leases/lifecycle.ts';

/** Date d'échéance du loyer d'un mois : le jour de paiement du bail (1 à 28, existe chaque mois). */
export const rentDueDate = (period: Date, paymentDay: number) =>
  new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth(), paymentDay));

/**
 * Baux qui doivent un loyer pour le mois `period` : actifs, commencés au plus tard ce mois-là,
 * et dont la date de fin (jour où le box redevient libre) tombe après le 1er du mois. Un bail
 * qui se termine dans le mois le doit en entier, comme le premier mois (A5).
 */
export const leasesOwingRent = (period: Date): Prisma.LeaseWhereInput => ({
  status: 'ACTIVE',
  startDate: { lt: addMonths(period, 1) },
  OR: [{ endDate: null }, { endDate: { gt: period } }],
});

/**
 * Tâche planifiée « création des échéances » : une échéance de loyer (PENDING) par bail actif
 * pour le mois en cours, au montant du loyer, due au jour de paiement du bail.
 *
 * Sans doublon : l'index unique (bail, type, mois) refuse une seconde échéance, et
 * `skipDuplicates` l'ignore. Relancer la tâche, ou la lancer en même temps deux fois, ne crée
 * rien de plus. Le premier loyer d'un bail, créé à l'activation, est déjà là : il est sauté.
 * Les dépôts de garantie ne sont jamais créés ici, seulement à l'activation.
 */
export async function createMonthlyPayments(
  prisma: PrismaClient,
  now = new Date(),
  /** Restreint la tâche à certains baux (tests). */
  scope: Prisma.LeaseWhereInput = {},
) {
  const period = monthOf(parisToday(now));
  const leases = await prisma.lease.findMany({
    where: { AND: [leasesOwingRent(period), scope] },
    select: { id: true, monthlyRentCents: true, paymentDay: true },
  });
  if (leases.length === 0) return { period: period.toISOString().slice(0, 7), created: 0 };
  const { count } = await prisma.payment.createMany({
    data: leases.map((lease) => ({
      leaseId: lease.id,
      kind: 'RENT' as const,
      period,
      dueDate: rentDueDate(period, lease.paymentDay),
      amountDueCents: lease.monthlyRentCents,
    })),
    skipDuplicates: true,
  });
  return { period: period.toISOString().slice(0, 7), created: count };
}
