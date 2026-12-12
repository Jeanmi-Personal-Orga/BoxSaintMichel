import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIME_TYPES,
  documentListQuerySchema,
  documentUploadQuerySchema,
  isSensitiveDocumentType,
  type DocumentUploadQuery,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { decryptBuffer, encryptBuffer } from '../crypto.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { deleteDocuments, visibleTo } from '../files/documents.ts';
import { extensionOf, sniffMimeType } from '../files/sniff.ts';
import { newFileKey, type FileStorage } from '../files/storage.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

type DocumentParams = { companyId: string; documentId: string };

const documentSelect = {
  id: true,
  type: true,
  mimeType: true,
  sizeBytes: true,
  siteId: true,
  unitId: true,
  leaseId: true,
  tenantId: true,
  applicationId: true,
  emailMessageId: true,
  fileName: true,
  reviewStatus: true,
  validUntil: true,
  deleteAfter: true,
  uploadedById: true,
  createdAt: true,
} satisfies Prisma.DocumentSelect;

const mismatch = (message: string) =>
  new AppError(400, 'VALIDATION_ERROR', message, [{ path: '', message }]);

export const documentRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  storage: FileStorage;
}> = async (app, { prisma, storage }) => {
  // Le corps est le fichier lui-même, 10 Mo au plus (charte technique).
  app.addContentTypeParser(
    [...DOCUMENT_MIME_TYPES],
    { parseAs: 'buffer', bodyLimit: DOCUMENT_MAX_BYTES },
    (_request, body, done) => done(null, body),
  );

  /**
   * Vérifie que chaque rattachement appartient à la société et complète ceux qui s'en
   * déduisent : un bail donne son box, son locataire et son site ; un box donne son site.
   */
  async function resolveAttachment(companyId: string, query: DocumentUploadQuery) {
    let { siteId, unitId, tenantId } = query;
    const { leaseId } = query;
    if (leaseId) {
      const lease = await prisma.lease.findFirst({
        where: { id: leaseId, unit: { site: { companyId } } },
        select: { unitId: true, tenantId: true },
      });
      if (!lease) throw notFound('Bail introuvable.');
      if (unitId && unitId !== lease.unitId) throw mismatch("Le box n'est pas celui du bail.");
      if (tenantId && tenantId !== lease.tenantId) {
        throw mismatch("Le locataire n'est pas celui du bail.");
      }
      ({ unitId, tenantId } = lease);
    }
    if (unitId) {
      const unit = await prisma.unit.findFirst({
        where: { id: unitId, site: { companyId } },
        select: { siteId: true },
      });
      if (!unit) throw notFound('Box introuvable.');
      if (siteId && siteId !== unit.siteId) throw mismatch("Le box n'est pas sur ce site.");
      siteId = unit.siteId;
    } else if (siteId) {
      const site = await prisma.site.count({ where: { id: siteId, companyId } });
      if (!site) throw notFound('Site introuvable.');
    }
    if (tenantId && !leaseId) {
      const tenant = await prisma.tenant.count({ where: { id: tenantId, companyId } });
      if (!tenant) throw notFound('Locataire introuvable.');
    }
    return {
      siteId: siteId ?? null,
      unitId: unitId ?? null,
      leaseId: leaseId ?? null,
      tenantId: tenantId ?? null,
    };
  }

  async function findDocument(
    companyId: string,
    documentId: string,
    role: Parameters<typeof visibleTo>[0],
  ) {
    const document = await prisma.document.findFirst({
      where: { id: documentId, companyId, ...visibleTo(role) },
      select: { ...documentSelect, fileKey: true, isEncrypted: true },
    });
    if (!document) throw notFound('Document introuvable.');
    return document;
  }

  app.get('/companies/:companyId/documents', { config: { access: READ } }, async (request) => {
    const { type, ...attachment } = parse(documentListQuerySchema, request.query);
    const { companyId, role } = request.membership;
    const filters: Prisma.DocumentWhereInput[] = [
      visibleTo(role),
      // Pièces jointes d'un email pas encore rangé : elles restent sur l'email (W18).
      { NOT: { emailMessage: { is: { unitId: null, tenantId: null } } } },
    ];
    if (type) filters.push({ type });
    const documents = await prisma.document.findMany({
      where: { companyId, ...attachment, AND: filters },
      select: documentSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    // Format commun des listes (spécification) : `items`, et `nextCursor` pour la pagination à venir.
    return { items: documents, nextCursor: null };
  });

  /**
   * Envoi d'un fichier : le corps est le fichier, avec son Content-Type (PDF, JPEG, PNG, WebP) ;
   * le type et le rattachement passent dans l'adresse. Le type réel est lu dans le fichier.
   * Les pièces personnelles sont chiffrées avant d'être écrites sur le disque.
   */
  app.post(
    '/companies/:companyId/documents',
    { config: { access: WRITE } },
    async (request, reply) => {
      const query = parse(documentUploadQuerySchema, request.query);
      const { companyId } = request.membership;
      const mimeType = Buffer.isBuffer(request.body) ? sniffMimeType(request.body) : null;
      if (!mimeType) {
        throw new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Envoyez un PDF ou une photo (JPEG, PNG ou WebP).',
        );
      }
      const file = request.body as Buffer;
      const attachment = await resolveAttachment(companyId, query);

      const isEncrypted = isSensitiveDocumentType(query.type);
      const fileKey = newFileKey();
      await storage.put(fileKey, isEncrypted ? encryptBuffer(file) : file);
      try {
        const document = await prisma.document.create({
          data: {
            companyId,
            ...attachment,
            type: query.type,
            fileKey,
            mimeType,
            sizeBytes: file.length,
            isEncrypted,
            uploadedById: request.userId,
          },
          select: documentSelect,
        });
        reply.code(201);
        return document;
      } catch (error) {
        await storage.delete(fileKey);
        throw error;
      }
    },
  );

  /**
   * Téléchargement après contrôle des droits : jamais d'accès direct au fichier. Chaque
   * lecture d'une pièce personnelle est tracée dans le journal.
   */
  app.get(
    '/companies/:companyId/documents/:documentId/file',
    { config: { access: READ } },
    async (request, reply) => {
      const { documentId } = request.params as DocumentParams;
      const { companyId, role } = request.membership;
      const document = await findDocument(companyId, documentId, role);
      let stored: Buffer;
      try {
        stored = await storage.get(document.fileKey);
      } catch (error) {
        request.log.error({ err: error, documentId }, 'fichier du document absent du stockage');
        throw notFound('Le fichier de ce document est introuvable.');
      }
      const file = document.isEncrypted ? decryptBuffer(stored) : stored;
      if (isSensitiveDocumentType(document.type)) {
        await prisma.auditLog.create({
          data: {
            userId: request.userId,
            companyId,
            action: 'DOCUMENT_DOWNLOADED',
            entityType: 'Document',
            entityId: document.id,
          },
        });
      }
      const extension = extensionOf[document.mimeType as keyof typeof extensionOf] ?? 'bin';
      const name = `${document.type.toLowerCase().replaceAll('_', '-')}-${document.id.slice(0, 8)}.${extension}`;
      return reply
        .header('content-type', document.mimeType)
        .header('content-disposition', `attachment; filename="${name}"`)
        .header('cache-control', 'private, no-store')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(file);
    },
  );

  app.delete(
    '/companies/:companyId/documents/:documentId',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { documentId } = request.params as DocumentParams;
      const { companyId, role } = request.membership;
      const document = await findDocument(companyId, documentId, role);
      if (document.type === 'RECEIPT') {
        throw new AppError(
          409,
          'DOCUMENT_PROTECTED',
          'Une quittance ne se supprime pas : elle fait partie de la comptabilité.',
        );
      }
      await deleteDocuments(prisma, storage, [document]);
      await prisma.auditLog.create({
        data: {
          userId: request.userId,
          companyId,
          action: 'DOCUMENT_DELETED',
          entityType: 'Document',
          entityId: document.id,
        },
      });
      reply.code(204);
    },
  );
};
