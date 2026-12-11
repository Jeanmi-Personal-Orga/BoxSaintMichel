import type { PrismaClient } from '@prisma/client';
import { config } from '../config.ts';
import { senderAddress, type Mailer, type MailMessage } from './mailer.ts';

type Db = Pick<PrismaClient, 'emailMessage' | 'company' | 'lease'>;
type Filing =
  | { companyId: string; unitId?: string | null; tenantId?: string | null }
  | { companyId: string; leaseId: string };

/**
 * Envoie un email à un locataire, puis le range dans les emails de la société (sortant, rattaché
 * au box et au locataire) pour qu'il apparaisse dans « Documents et emails » (W12). Un échec
 * d'envoi remonte, comme avant, et rien n'est rangé. Un échec du rangement ne fait pas échouer
 * l'envoi, déjà parti : il est seulement signalé par `onFilingError`.
 */
export async function sendToTenant(
  prisma: Db,
  mailer: Mailer,
  message: MailMessage,
  filing: Filing,
  onFilingError: (error: unknown) => void = () => undefined,
) {
  await mailer.send(message);
  try {
    return await fileSent(prisma, message, filing);
  } catch (error) {
    onFilingError(error);
    return null;
  }
}

/** Range un email envoyé, sans l'envoyer. */
export async function fileSent(prisma: Db, message: MailMessage, filing: Filing) {
  const { unitId = null, tenantId = null } =
    'leaseId' in filing
      ? ((await prisma.lease.findUnique({
          where: { id: filing.leaseId },
          select: { unitId: true, tenantId: true },
        })) ?? {})
      : filing;
  const company = await prisma.company.findUnique({
    where: { id: filing.companyId },
    select: { inboundEmail: true },
  });
  return prisma.emailMessage.create({
    data: {
      companyId: filing.companyId,
      unitId,
      tenantId,
      direction: 'OUT',
      fromAddress: company?.inboundEmail ?? senderAddress(config.smtp.from),
      toAddress: message.to,
      subject: message.subject,
      bodyText: message.text.trim(),
    },
    select: { id: true, subject: true, receivedAt: true },
  });
}
