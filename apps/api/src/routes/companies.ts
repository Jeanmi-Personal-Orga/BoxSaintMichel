import { companyCreateSchema, companyUpdateSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { AppError, parse } from '../errors.ts';
import type { FileStorage } from '../files/storage.ts';
import { purgeLeases } from '../leases/purge.ts';
import { config } from '../config.ts';
import { uniqueSlug } from '../sites/slug.ts';

/** Champs renvoyés pour une société. Pas d'IBAN pendant la bêta (aucune donnée bancaire). */
const companySelect = {
  id: true,
  name: true,
  legalForm: true,
  siret: true,
  address: true,
  inboundEmail: true,
} as const;

export const companyRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  storage: FileStorage;
}> = async (app, { prisma, storage }) => {
  /** Crée une société ; son créateur en devient propriétaire. */
  app.post('/companies', { config: { access: 'user' } }, async (request, reply) => {
    const input = parse(companyCreateSchema, request.body);
    // Adresse dédiée (W12) : les emails qui y arrivent sont rangés dans la société.
    const local = await uniqueSlug(input.name, async (slug) =>
      Boolean(
        await prisma.company.findUnique({
          where: { inboundEmail: `${slug}@${config.inboundEmailDomain}` },
          select: { id: true },
        }),
      ),
    );
    const company = await prisma.company.create({
      data: {
        ...input,
        inboundEmail: `${local}@${config.inboundEmailDomain}`,
        memberships: { create: { userId: request.userId, role: 'OWNER' } },
      },
      select: companySelect,
    });
    reply.code(201);
    return { ...company, role: 'OWNER' as const };
  });

  app.get(
    '/companies/:companyId',
    { config: { access: ['OWNER', 'MANAGER', 'PARTNER'] } },
    async (request) => {
      const company = await prisma.company.findUniqueOrThrow({
        where: { id: request.membership.companyId },
        select: companySelect,
      });
      return { ...company, role: request.membership.role };
    },
  );

  app.patch('/companies/:companyId', { config: { access: ['OWNER'] } }, async (request) => {
    const input = parse(companyUpdateSchema, request.body);
    const company = await prisma.company.update({
      where: { id: request.membership.companyId },
      data: input,
      select: companySelect,
    });
    return { ...company, role: request.membership.role };
  });

  /**
   * Supprime la société si elle n'a plus de bail actif. Les baux terminés et leurs échéances
   * sont supprimés avec elle (ils bloqueraient sinon la suppression des box). Les documents
   * partent avec la société ; leurs fichiers sont effacés une fois la suppression validée.
   */
  app.delete('/companies/:companyId', { config: { access: ['OWNER'] } }, async (request, reply) => {
    const { companyId } = request.membership;
    const leaseInCompany = { unit: { site: { companyId } } };
    const files = await prisma.$transaction(async (tx) => {
      const active = await tx.lease.count({ where: { ...leaseInCompany, status: 'ACTIVE' } });
      if (active > 0) {
        throw new AppError(
          409,
          'COMPANY_HAS_ACTIVE_LEASES',
          `Cette société a encore ${active} bail${active > 1 ? 'x' : ''} actif${active > 1 ? 's' : ''}. Terminez-les avant de la supprimer.`,
        );
      }
      await purgeLeases(tx, leaseInCompany);
      const documents = await tx.document.findMany({
        where: { companyId },
        select: { fileKey: true },
      });
      await tx.company.delete({ where: { id: companyId } });
      await tx.auditLog.create({
        data: {
          userId: request.userId,
          companyId,
          action: 'COMPANY_DELETED',
          entityType: 'Company',
          entityId: companyId,
        },
      });
      return documents.map((d) => d.fileKey);
    });
    for (const key of files) {
      await storage.delete(key).catch((error: unknown) => {
        request.log.error({ err: error, key }, 'fichier non supprimé avec la société');
      });
    }
    reply.code(204);
  });
};
