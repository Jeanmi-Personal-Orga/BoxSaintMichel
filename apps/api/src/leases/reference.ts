import type { Prisma } from '@prisma/client';

/**
 * Référence de virement d'un bail (document Paiements) : « LBX- » et la référence du box, ex. LBX-A07.
 * Elle est unique sur toute la plateforme : si elle est prise (même box dans une autre société, ou
 * bail précédent du box), on ajoute un numéro : LBX-A07-2, LBX-A07-3…
 */
export async function newPaymentReference(tx: Prisma.TransactionClient, unitReference: string) {
  const base = `LBX-${
    unitReference
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'BOX'
  }`;
  const taken = new Set(
    (
      await tx.lease.findMany({
        where: { paymentReference: { startsWith: base } },
        select: { paymentReference: true },
      })
    ).map((l) => l.paymentReference),
  );
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
