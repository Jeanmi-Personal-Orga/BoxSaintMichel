import type { Prisma } from '@prisma/client';

/**
 * Référence de virement d'un bail (document Paiements) : « LBX- » et la référence du box, ex. LBX-A07.
 * Elle est unique sur toute la plateforme : si elle est prise (même box dans une autre société, ou
 * bail précédent du box), on ajoute un numéro : LBX-A07-2, LBX-A07-3… À appeler dans la
 * transaction qui crée le bail.
 */
export async function newPaymentReference(tx: Prisma.TransactionClient, unitReference: string) {
  const base = `LBX-${
    unitReference
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'BOX'
  }`;
  // Deux baux créés en même temps sur un box de même nom (deux sociétés) liraient la même liste
  // et prendraient la même référence : un verrou de transaction sur la base les fait passer l'un
  // après l'autre ; le second voit la référence du premier.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${base}))`;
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
