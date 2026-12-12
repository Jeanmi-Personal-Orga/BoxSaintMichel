import type { PrismaClient } from '@prisma/client';
import { config } from '../config.ts';
import { decrypt } from '../crypto.ts';
import { accessCodeEmail, MASKED_CODE } from '../emails/access-code.ts';
import type { Mailer } from '../emails/mailer.ts';
import { fileSent } from '../emails/store.ts';

/**
 * Envoie au locataire le code d'accès de son box quand il devient visible dans son espace : bail
 * actif, premier paiement reçu, code renseigné (même règle que le portail). Une seule fois par
 * bail (`accessCodeSentAt`), sauf `codeChanged` : le propriétaire vient de saisir ou de changer
 * le code du box. Le locataire qui avait reçu l'ancien reçoit « Nouveau code d'accès », celui qui
 * n'avait encore rien reçu reçoit le premier email.
 *
 * La date d'envoi est posée avant l'envoi, par une mise à jour conditionnelle : deux paiements
 * confirmés en même temps n'envoient qu'un email. Si l'envoi échoue, elle est remise à son état
 * d'avant, pour que le prochain paiement ou changement de code réessaie.
 *
 * Renvoie true si un email est parti.
 */
export async function sendAccessCodeIfDue(
  prisma: PrismaClient,
  mailer: Mailer,
  leaseId: string,
  options: { codeChanged?: boolean; now?: Date; onFilingError?: (error: unknown) => void } = {},
) {
  const { codeChanged = false, now = new Date(), onFilingError } = options;
  const lease = await prisma.lease.findUnique({
    where: { id: leaseId },
    select: {
      status: true,
      accessCodeSentAt: true,
      unitId: true,
      tenantId: true,
      tenant: { select: { firstName: true, email: true } },
      unit: {
        select: {
          reference: true,
          accessCodeEncrypted: true,
          site: {
            select: { name: true, address: true, company: { select: { id: true, name: true } } },
          },
        },
      },
      _count: { select: { payments: { where: { amountPaidCents: { gt: 0 } } } } },
    },
  });
  if (!lease || lease.status !== 'ACTIVE' || lease._count.payments === 0) return false;
  if (!lease.unit.accessCodeEncrypted) return false;
  if (lease.accessCodeSentAt !== null && !codeChanged) return false;
  const changed = lease.accessCodeSentAt !== null;

  const previous = lease.accessCodeSentAt;
  const { count } = await prisma.lease.updateMany({
    where: { id: leaseId, accessCodeSentAt: previous },
    data: { accessCodeSentAt: now },
  });
  if (count === 0) return false;

  const code = decrypt(lease.unit.accessCodeEncrypted);
  const { site } = lease.unit;
  const write = (shown: string) =>
    accessCodeEmail({
      to: lease.tenant.email,
      companyName: site.company.name,
      firstName: lease.tenant.firstName,
      unitReference: lease.unit.reference,
      siteName: site.name,
      siteAddress: site.address,
      code: shown,
      changed,
      link: `${config.webUrl}/espace`,
    });
  const message = write(code);
  try {
    await mailer.send(message);
  } catch (error) {
    await prisma.lease.updateMany({
      where: { id: leaseId, accessCodeSentAt: now },
      data: { accessCodeSentAt: previous },
    });
    throw error;
  }
  // Rangé dans « Documents et emails » comme les autres emails au locataire, code masqué.
  // L'email est parti : un échec du rangement est seulement signalé.
  try {
    await fileSent(prisma, write(MASKED_CODE), {
      companyId: site.company.id,
      unitId: lease.unitId,
      tenantId: lease.tenantId,
    });
  } catch (error) {
    onFilingError?.(error);
  }
  return true;
}
