import {
  candidateDocumentQuerySchema,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIME_TYPES,
  DOCUMENT_REQUEST_REASON_LABELS,
  DOCUMENT_TYPE_LABELS,
  documentRejectSchema,
  documentRequestSchema,
  documentRequirementsSchema,
  isSensitiveDocumentType,
} from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { askedDocuments, DOCUMENT_REQUEST_DAYS } from '../applications/documents.ts';
import { extendApplicationUntil, openApplication } from '../applications/lifecycle.ts';
import { config } from '../config.ts';
import { encryptBuffer } from '../crypto.ts';
import { parisToday } from '../dates.ts';
import { documentRequestedEmail } from '../emails/applications.ts';
import { tenantDocumentRejectedEmail } from '../emails/portal.ts';
import { sendToTenant } from '../emails/store.ts';
import type { Mailer } from '../emails/mailer.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { sniffMimeType } from '../files/sniff.ts';
import { type FileStorage, newFileKey } from '../files/storage.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;
const DAY = 24 * 60 * 60 * 1000;

const candidateDocumentSelect = {
  id: true,
  type: true,
  reviewStatus: true,
  validUntil: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} as const;

/** Une date du calendrier en AAAA-MM-JJ. */
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * Pièces des candidats (W9) : documents demandés par site, dépôt et suppression par le
 * candidat, validation et nouvelle demande par le propriétaire ou le gestionnaire.
 */
export const candidateDocumentRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  storage: FileStorage;
  mailer: Mailer;
}> = async (app, { prisma, storage, mailer }) => {
  // Le corps est le fichier lui-même, 10 Mo au plus (charte technique).
  app.addContentTypeParser(
    [...DOCUMENT_MIME_TYPES],
    { parseAs: 'buffer', bodyLimit: DOCUMENT_MAX_BYTES },
    (_request, body, done) => done(null, body),
  );

  // ─── Réglages du site ──────────────────────────────────────────────────────

  async function findSite(companyId: string, siteId: string) {
    const site = await prisma.site.findFirst({
      where: { id: siteId, companyId },
      select: { id: true },
    });
    if (!site) throw notFound('Site introuvable.');
    return site;
  }

  app.get(
    '/companies/:companyId/sites/:siteId/document-requirements',
    { config: { access: READ } },
    async (request) => {
      const { siteId } = request.params as { siteId: string };
      await findSite(request.membership.companyId, siteId);
      return { items: await askedDocuments(prisma, siteId) };
    },
  );

  /** Remplace la liste des pièces demandées ; la pièce d'identité reste toujours exigée. */
  app.put(
    '/companies/:companyId/sites/:siteId/document-requirements',
    { config: { access: WRITE } },
    async (request) => {
      const { siteId } = request.params as { siteId: string };
      await findSite(request.membership.companyId, siteId);
      const { items } = parse(documentRequirementsSchema, request.body);
      if (items.some((i) => i.type === 'BANK_DETAILS')) {
        const message = 'Le RIB ne peut pas être demandé pendant la bêta.';
        throw new AppError(400, 'VALIDATION_ERROR', message, [{ path: 'items', message }]);
      }
      await prisma.$transaction([
        prisma.siteDocumentRequirement.deleteMany({ where: { siteId } }),
        prisma.siteDocumentRequirement.createMany({
          data: items.map((i) => ({ siteId, type: i.type, isRequired: i.isRequired })),
          skipDuplicates: true,
        }),
      ]);
      return { items: await askedDocuments(prisma, siteId) };
    },
  );

  // ─── Côté candidat ─────────────────────────────────────────────────────────

  async function findOwnApplication(userId: string, applicationId: string) {
    const application = await prisma.application.findFirst({
      where: { id: applicationId, tenant: { userId } },
      select: {
        id: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        documentsConsentAt: true,
        tenantId: true,
        unitId: true,
        tenant: { select: { companyId: true } },
        unit: { select: { siteId: true } },
      },
    });
    if (!application) throw notFound('Demande introuvable.');
    return application;
  }

  /**
   * Dépose une pièce, ou la remplace tant qu'elle n'est pas validée. Refusée si la pièce
   * d'identité a expiré. Une pièce redemandée est marquée comme renvoyée. La photo floue est
   * arrêtée avant l'envoi, dans le navigateur ; ici, seuls le format et la taille comptent.
   */
  app.post(
    '/me/applications/:applicationId/documents',
    { config: { access: 'user' } },
    async (request, reply) => {
      const { applicationId } = request.params as { applicationId: string };
      const query = parse(candidateDocumentQuerySchema, request.query);
      const application = await findOwnApplication(request.userId, applicationId);
      const open =
        application.status === 'ACCEPTED' ||
        (application.status === 'PENDING' && application.expiresAt > new Date());
      if (!open) {
        throw new AppError(409, 'APPLICATION_NOT_PENDING', 'Cette demande est close.');
      }
      const asked = await askedDocuments(prisma, application.unit.siteId);
      if (!asked.some((a) => a.type === query.type)) {
        throw new AppError(400, 'DOCUMENT_NOT_ASKED', 'Ce site ne demande pas cette pièce.');
      }
      if (!application.documentsConsentAt && query.consent !== '1') {
        throw new AppError(
          400,
          'CONSENT_REQUIRED',
          'Acceptez que vos documents soient transmis au propriétaire.',
          [
            {
              path: 'consent',
              message: 'Acceptez que vos documents soient transmis au propriétaire.',
            },
          ],
        );
      }
      if (query.type === 'ID_DOCUMENT' && !query.validUntil) {
        const message = 'Indiquez la date de fin de validité de la pièce.';
        throw new AppError(400, 'VALIDATION_ERROR', message, [{ path: 'validUntil', message }]);
      }
      const validUntil = query.validUntil ? new Date(`${query.validUntil}T00:00:00.000Z`) : null;
      if (validUntil && validUntil < parisToday()) {
        const message =
          'Cette pièce a expiré. Envoyez une pièce en cours de validité, ou le récépissé de renouvellement.';
        throw new AppError(400, 'DOCUMENT_EXPIRED', message, [{ path: 'validUntil', message }]);
      }
      const mimeType = Buffer.isBuffer(request.body) ? sniffMimeType(request.body) : null;
      if (!mimeType) {
        throw new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Envoyez un PDF ou une photo (JPEG, PNG ou WebP).',
        );
      }
      const previous = await prisma.document.findMany({
        where: { applicationId, type: query.type },
        select: { id: true, fileKey: true, reviewStatus: true },
      });
      if (previous.some((d) => d.reviewStatus === 'VALIDATED')) {
        throw new AppError(
          409,
          'DOCUMENT_ALREADY_VALIDATED',
          'Cette pièce est déjà validée par le propriétaire.',
        );
      }

      const file = request.body as Buffer;
      const isEncrypted = isSensitiveDocumentType(query.type);
      const fileKey = newFileKey();
      await storage.put(fileKey, isEncrypted ? encryptBuffer(file) : file);
      try {
        const document = await prisma.$transaction(async (tx) => {
          if (!application.documentsConsentAt) {
            await tx.application.update({
              where: { id: applicationId },
              data: { documentsConsentAt: new Date() },
            });
          }
          await tx.document.deleteMany({ where: { id: { in: previous.map((d) => d.id) } } });
          const created = await tx.document.create({
            data: {
              companyId: application.tenant.companyId,
              siteId: application.unit.siteId,
              unitId: application.unitId,
              tenantId: application.tenantId,
              applicationId,
              type: query.type,
              fileKey,
              mimeType,
              sizeBytes: file.length,
              isEncrypted,
              uploadedById: request.userId,
              reviewStatus: 'PENDING',
              validUntil,
            },
            select: candidateDocumentSelect,
          });
          await tx.documentRequest.updateMany({
            where: { applicationId, documentType: query.type, status: 'OPEN' },
            data: { status: 'FULFILLED', fulfilledDocumentId: created.id },
          });
          return created;
        });
        await Promise.all(previous.map((d) => storage.delete(d.fileKey)));
        reply.code(201);
        return { ...document, validUntil: day(document.validUntil) };
      } catch (error) {
        await storage.delete(fileKey);
        throw error;
      }
    },
  );

  /** Retire une pièce pas encore validée (droit de suppression, encadré RGPD). */
  app.delete(
    '/me/applications/:applicationId/documents/:documentId',
    { config: { access: 'user' } },
    async (request, reply) => {
      const { applicationId, documentId } = request.params as {
        applicationId: string;
        documentId: string;
      };
      await findOwnApplication(request.userId, applicationId);
      const document = await prisma.document.findFirst({
        where: { id: documentId, applicationId },
        select: { id: true, fileKey: true, reviewStatus: true },
      });
      if (!document) throw notFound('Pièce introuvable.');
      if (document.reviewStatus === 'VALIDATED') {
        throw new AppError(
          409,
          'DOCUMENT_ALREADY_VALIDATED',
          'Cette pièce est validée : demandez sa suppression au propriétaire.',
        );
      }
      await prisma.document.delete({ where: { id: document.id } });
      await storage.delete(document.fileKey);
      reply.code(204);
    },
  );

  // ─── Côté propriétaire ─────────────────────────────────────────────────────

  /** Valide une pièce d'une demande encore ouverte. */
  app.post(
    '/companies/:companyId/documents/:documentId/validate',
    { config: { access: WRITE } },
    async (request) => {
      const { documentId } = request.params as { documentId: string };
      const document = await prisma.document.findFirst({
        where: {
          id: documentId,
          companyId: request.membership.companyId,
          reviewStatus: { not: null },
        },
        select: { id: true, application: { select: { status: true } } },
      });
      if (!document) throw notFound('Pièce introuvable.');
      if (document.application && !['PENDING', 'ACCEPTED'].includes(document.application.status)) {
        throw new AppError(409, 'APPLICATION_NOT_PENDING', 'Cette demande est close.');
      }
      return prisma.document.update({
        where: { id: document.id },
        data: { reviewStatus: 'VALIDATED', reviewedById: request.userId, reviewedAt: new Date() },
        select: { id: true, reviewStatus: true, reviewedAt: true },
      });
    },
  );

  /**
   * Refuse un document déposé par le locataire depuis son espace (W17) : il passe en REJECTED, et
   * le locataire est prévenu par email, avec le mot du propriétaire s'il en laisse un. Les pièces
   * d'une demande de location se redemandent, elles, avec un motif et un délai.
   */
  app.post(
    '/companies/:companyId/documents/:documentId/reject',
    { config: { access: WRITE } },
    async (request) => {
      const { documentId } = request.params as { documentId: string };
      const { message } = parse(documentRejectSchema, request.body ?? {});
      const document = await prisma.document.findFirst({
        where: {
          id: documentId,
          companyId: request.membership.companyId,
          reviewStatus: { not: null },
          applicationId: null,
        },
        select: {
          id: true,
          type: true,
          leaseId: true,
          unit: { select: { reference: true } },
          tenant: { select: { firstName: true, email: true } },
          company: { select: { name: true } },
        },
      });
      if (!document) throw notFound('Document introuvable.');
      const updated = await prisma.document.update({
        where: { id: document.id },
        data: { reviewStatus: 'REJECTED', reviewedById: request.userId, reviewedAt: new Date() },
        select: { id: true, reviewStatus: true, reviewedAt: true },
      });
      if (document.tenant && document.unit) {
        const email = tenantDocumentRejectedEmail({
          to: document.tenant.email,
          companyName: document.company.name,
          firstName: document.tenant.firstName,
          unitReference: document.unit.reference,
          documentLabel: DOCUMENT_TYPE_LABELS[document.type],
          message: message || null,
          link: `${config.webUrl}/espace/documents`,
        });
        const log = (error: unknown) =>
          request.log.error({ err: error, documentId }, 'email de refus non envoyé');
        await sendToTenant(
          prisma,
          mailer,
          email,
          document.leaseId
            ? { companyId: request.membership.companyId, leaseId: document.leaseId }
            : { companyId: request.membership.companyId },
          log,
        ).catch(log);
      }
      return updated;
    },
  );

  /**
   * Redemande une pièce : celle déposée passe en REJECTED, le candidat a 7 jours pour en
   * renvoyer une, faute de quoi sa demande est annulée. Il est prévenu par email.
   */
  app.post(
    '/companies/:companyId/applications/:applicationId/document-requests',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { applicationId } = request.params as { applicationId: string };
      const input = parse(documentRequestSchema, request.body);
      const application = await prisma.application.findFirst({
        where: {
          id: applicationId,
          tenant: { companyId: request.membership.companyId },
          ...openApplication(),
        },
        select: {
          id: true,
          tenant: { select: { email: true, firstName: true } },
          unit: { select: { reference: true, site: { select: { name: true } } } },
        },
      });
      if (!application) {
        throw new AppError(
          409,
          'APPLICATION_NOT_PENDING',
          'Une pièce ne se redemande que sur une demande en attente.',
        );
      }
      const now = new Date();
      const dueAt = new Date(now.getTime() + DOCUMENT_REQUEST_DAYS * DAY);
      const created = await prisma.$transaction(async (tx) => {
        await tx.document.updateMany({
          where: { applicationId, type: input.documentType, reviewStatus: { not: null } },
          data: { reviewStatus: 'REJECTED', reviewedById: request.userId, reviewedAt: now },
        });
        // Une seule demande ouverte par pièce : la nouvelle remplace la précédente.
        await tx.documentRequest.updateMany({
          where: { applicationId, documentType: input.documentType, status: 'OPEN' },
          data: { status: 'EXPIRED' },
        });
        await extendApplicationUntil(tx, applicationId, dueAt);
        return tx.documentRequest.create({
          data: {
            applicationId,
            documentType: input.documentType,
            reason: input.reason,
            message: input.message || null,
            dueAt,
            requestedById: request.userId,
          },
          select: {
            id: true,
            documentType: true,
            reason: true,
            message: true,
            dueAt: true,
            status: true,
          },
        });
      });
      const company = await prisma.company.findUniqueOrThrow({
        where: { id: request.membership.companyId },
        select: { name: true },
      });
      await mailer
        .send(
          documentRequestedEmail({
            to: application.tenant.email,
            companyName: company.name,
            unitReference: application.unit.reference,
            siteName: application.unit.site.name,
            documentLabel: DOCUMENT_TYPE_LABELS[input.documentType],
            reasonLabel: DOCUMENT_REQUEST_REASON_LABELS[input.reason],
            message: created.message,
            dueAt,
            link: `${config.webUrl}/espace/demandes/${applicationId}/pieces`,
          }),
        )
        .catch((error: unknown) => request.log.error({ err: error }, 'email non envoyé'));
      reply.code(201);
      return created;
    },
  );
};
