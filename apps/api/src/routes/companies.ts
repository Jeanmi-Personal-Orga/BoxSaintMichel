import { companyCreateSchema, companyUpdateSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { AppError, parse } from '../errors.ts';

/** Champs renvoyés pour une société. Pas d'IBAN pendant la bêta (aucune donnée bancaire). */
const companySelect = {
  id: true,
  name: true,
  legalForm: true,
  siret: true,
  address: true,
  inboundEmail: true,
} as const;

export const companyRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  /** Crée une société ; son créateur en devient propriétaire. */
  app.post('/companies', { config: { access: 'user' } }, async (request, reply) => {
    const input = parse(companyCreateSchema, request.body);
    const company = await prisma.company.create({
      data: { ...input, memberships: { create: { userId: request.userId, role: 'OWNER' } } },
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
   * sont supprimés avec elle (ils bloqueraient sinon la suppression des box).
   */
  app.delete('/companies/:companyId', { config: { access: ['OWNER'] } }, async (request, reply) => {
    const { companyId } = request.membership;
    const leaseInCompany = { unit: { site: { companyId } } };
    await prisma.$transaction(async (tx) => {
      const active = await tx.lease.count({ where: { ...leaseInCompany, status: 'ACTIVE' } });
      if (active > 0) {
        throw new AppError(
          409,
          'COMPANY_HAS_ACTIVE_LEASES',
          `Cette société a encore ${active} bail${active > 1 ? 'x' : ''} actif${active > 1 ? 's' : ''}. Terminez-les avant de la supprimer.`,
        );
      }
      await tx.payment.deleteMany({ where: { lease: leaseInCompany } });
      await tx.lease.deleteMany({ where: leaseInCompany });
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
    });
    reply.code(204);
  });
};
