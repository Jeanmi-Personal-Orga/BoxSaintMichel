import type { PaymentMethod, Prisma, PrismaClient } from '@prisma/client';
import { parisToday } from '../dates.ts';

type Status = 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE';

/**
 * Statut d'une échéance d'après ce qui a été payé (document Paiements, « Cycle d'une
 * échéance ») : soldée → PAID ; non soldée et dépassée (dès le lendemain de la date
 * d'échéance) → LATE, même payée en partie, car elle reste due et relancée ; sinon PARTIAL si
 * une somme a été versée, PENDING sinon.
 */
export function paymentStatus(
  payment: { amountDueCents: number; amountPaidCents: number; dueDate: Date },
  today: Date,
): Status {
  if (payment.amountPaidCents >= payment.amountDueCents) return 'PAID';
  if (payment.dueDate < today) return 'LATE';
  return payment.amountPaidCents > 0 ? 'PARTIAL' : 'PENDING';
}

/**
 * Tâche planifiée « passage en retard » (chaque jour, 7 h) : les échéances non soldées dont la
 * date est passée passent en LATE. Relancée, elle ne change rien de plus.
 */
export async function markLatePayments(prisma: PrismaClient, now = new Date()) {
  const { count } = await prisma.payment.updateMany({
    where: { status: { in: ['PENDING', 'PARTIAL'] }, dueDate: { lt: parisToday(now) } },
    data: { status: 'LATE' },
  });
  return { late: count };
}

/**
 * Ajoute un paiement reçu à une échéance, dans une transaction. La base n'ajoute le montant que
 * s'il tient dans le reste dû au moment de l'écriture : deux saisies simultanées ne peuvent pas
 * dépasser le montant dû, quel que soit leur ordre. Renvoie false si le montant ne tient plus.
 */
export async function addPayment(
  tx: Prisma.TransactionClient,
  payment: { id: string; amountDueCents: number; dueDate: Date },
  input: { amountCents: number; paidAt: Date; method: PaymentMethod; confirmedById: string },
  today: Date,
) {
  const { count } = await tx.payment.updateMany({
    where: {
      id: payment.id,
      amountPaidCents: { lte: payment.amountDueCents - input.amountCents },
    },
    data: {
      amountPaidCents: { increment: input.amountCents },
      paidAt: input.paidAt,
      method: input.method,
      confirmedById: input.confirmedById,
    },
  });
  if (count === 0) return false;
  // La ligne reste verrouillée jusqu'à la fin de la transaction : le total relu est le bon.
  const { amountPaidCents } = await tx.payment.findUniqueOrThrow({
    where: { id: payment.id },
    select: { amountPaidCents: true },
  });
  await tx.payment.update({
    where: { id: payment.id },
    data: { status: paymentStatus({ ...payment, amountPaidCents }, today) },
  });
  return true;
}
