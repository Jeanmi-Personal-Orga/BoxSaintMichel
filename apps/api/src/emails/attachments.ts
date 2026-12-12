import {
  DOCUMENT_MAX_BYTES,
  type DocumentMimeType,
  type InboundEmailInput,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import { encryptBuffer } from '../crypto.ts';
import { sniffMimeType } from '../files/sniff.ts';
import { type FileStorage, newFileKey } from '../files/storage.ts';

type Attachment = NonNullable<InboundEmailInput['attachments']>[number];

/**
 * Nom de fichier affichable : sans chemin ni caractères de contrôle, 120 caractères au plus.
 * Il ne sert qu'à l'affichage : le fichier est rangé sous une clé tirée au hasard.
 */
export function cleanFileName(name: string | undefined, fallback: string) {
  const base = (name ?? '').split(/[/\\]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (clean || fallback).slice(0, 120);
}

export type KeptAttachment = {
  fileName: string;
  mimeType: DocumentMimeType;
  data: Buffer;
};

/**
 * Tri des pièces jointes d'un email reçu (W18) : les PDF et les photos de 10 Mo au plus sont
 * gardés, d'après leurs premiers octets (jamais d'après le nom ou le type annoncé) ; les autres
 * sont notés par leur nom, pour que le propriétaire sache qu'il en manque.
 */
export function sortAttachments(attachments: Attachment[]) {
  const kept: KeptAttachment[] = [];
  const dropped: string[] = [];
  attachments.forEach((a, i) => {
    const fileName = cleanFileName(a.filename, `piece-jointe-${i + 1}`);
    const data = Buffer.from(a.content, 'base64');
    const mimeType = data.length > 0 ? sniffMimeType(data) : null;
    if (!mimeType || data.length > DOCUMENT_MAX_BYTES) dropped.push(fileName);
    else kept.push({ fileName, mimeType, data });
  });
  return { kept, dropped };
}

/**
 * Écrit les pièces jointes gardées, chiffrées : une pièce jointe peut être une pièce d'identité
 * ou un RIB, et rien ne permet de le savoir à la réception. Renvoie les lignes à créer, et de quoi
 * effacer les fichiers si la base échoue ensuite.
 */
export async function storeAttachments(storage: FileStorage, kept: KeptAttachment[]) {
  const rows: Omit<Prisma.DocumentCreateManyEmailMessageInput, 'companyId'>[] = [];
  try {
    for (const a of kept) {
      const fileKey = newFileKey();
      await storage.put(fileKey, encryptBuffer(a.data));
      rows.push({
        type: 'OTHER',
        fileKey,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.data.length,
        isEncrypted: true,
      });
    }
  } catch (error) {
    await discard(storage, rows);
    throw error;
  }
  return rows;
}

export const discard = (storage: FileStorage, rows: { fileKey: string }[]) =>
  Promise.all(rows.map((r) => storage.delete(r.fileKey).catch(() => undefined)));

/**
 * Range les pièces jointes avec leur email : même box (et son site), même locataire. Appelé à la
 * réception et quand l'email est rangé à la main.
 */
export async function fileAttachments(
  prisma: PrismaClient | Prisma.TransactionClient,
  emailId: string,
) {
  const email = await prisma.emailMessage.findUniqueOrThrow({
    where: { id: emailId },
    select: { unitId: true, tenantId: true, unit: { select: { siteId: true } } },
  });
  await prisma.document.updateMany({
    where: { emailMessageId: emailId },
    data: {
      unitId: email.unitId,
      siteId: email.unit?.siteId ?? null,
      tenantId: email.tenantId,
    },
  });
}
