import { companyCreateSchema, type CompanyOverview, companyUpdateSchema } from '@loumybox/shared';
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
  /**
   * Page « Sociétés » (W21) : chaque société de l'utilisateur, ses sites, ses box et ses membres.
   * Les invitations en attente ne vont qu'au propriétaire, seul à pouvoir inviter.
   */
  app.get('/me/companies', { config: { access: 'user' } }, async (request) => {
    const memberships = await prisma.membership.findMany({
      where: { userId: request.userId },
      orderBy: { company: { name: 'asc' } },
      select: {
        role: true,
        company: {
          select: {
            id: true,
            name: true,
            inboundEmail: true,
            address: true,
            sites: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
            memberships: {
              where: { userId: { not: request.userId } },
              select: {
                id: true,
                role: true,
                user: { select: { firstName: true, lastName: true } },
              },
              orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
            },
            invitations: {
              where: { acceptedAt: null, expiresAt: { gt: new Date() } },
              select: { id: true, email: true, role: true, expiresAt: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    const ids = memberships.map((m) => m.company.id);
    const units = await prisma.unit.groupBy({
      by: ['siteId', 'status'],
      where: { site: { companyId: { in: ids } } },
      _count: true,
    });
    const siteCompany = new Map(
      memberships.flatMap((m) => m.company.sites.map((s) => [s.id, m.company.id] as const)),
    );
    const items: CompanyOverview[] = memberships.map(({ role, company }) => {
      const own = units.filter((u) => siteCompany.get(u.siteId) === company.id);
      return {
        id: company.id,
        name: company.name,
        role,
        inboundEmail: company.inboundEmail,
        address: company.address,
        sites: company.sites,
        units: {
          total: own.reduce((n, u) => n + u._count, 0),
          occupied: own.filter((u) => u.status === 'OCCUPIED').reduce((n, u) => n + u._count, 0),
        },
        members: company.memberships.map((m) => ({ id: m.id, role: m.role, ...m.user })),
        invitations:
          role === 'OWNER'
            ? company.invitations.map((i) => ({ ...i, expiresAt: i.expiresAt.toISOString() }))
            : [],
      };
    });
    return { items };
  });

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
