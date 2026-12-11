import { tenantCreateSchema, tenantUpdateSchema } from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { AppError, isUniqueViolation, notFound, parse } from '../errors.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

type TenantParams = { companyId: string; tenantId: string };

/** Jamais le RIB chiffré : la fiche dit seulement si le locataire a un compte portail. */
const tenantSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  address: true,
  paymentPreference: true,
  isProfessional: true,
  userId: true,
  createdAt: true,
} satisfies Prisma.TenantSelect;

function toTenant({ userId, ...tenant }: Prisma.TenantGetPayload<{ select: typeof tenantSelect }>) {
  return { ...tenant, hasAccount: userId !== null };
}

const emailTaken = () =>
  new AppError(
    409,
    'TENANT_EMAIL_TAKEN',
    'Un locataire de cette société a déjà cette adresse email.',
  );

export const tenantRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  async function findTenant(companyId: string, tenantId: string) {
    const tenant = await prisma.tenant.findFirst({
      where: { id: tenantId, companyId },
      select: tenantSelect,
    });
    if (!tenant) throw notFound('Locataire introuvable.');
    return tenant;
  }

  app.get('/companies/:companyId/tenants', { config: { access: READ } }, async (request) => {
    const tenants = await prisma.tenant.findMany({
      where: { companyId: request.membership.companyId },
      select: { ...tenantSelect, _count: { select: { leases: { where: { status: 'ACTIVE' } } } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return {
      items: tenants.map(({ _count, ...t }) => ({ ...toTenant(t), activeLeases: _count.leases })),
      nextCursor: null,
    };
  });

  app.post(
    '/companies/:companyId/tenants',
    { config: { access: WRITE } },
    async (request, reply) => {
      const input = parse(tenantCreateSchema, request.body);
      try {
        const tenant = await prisma.tenant.create({
          data: { ...input, companyId: request.membership.companyId },
          select: tenantSelect,
        });
        reply.code(201);
        return toTenant(tenant);
      } catch (error) {
        if (isUniqueViolation(error)) throw emailTaken();
        throw error;
      }
    },
  );

  app.get(
    '/companies/:companyId/tenants/:tenantId',
    { config: { access: READ } },
    async (request) => {
      const { tenantId } = request.params as TenantParams;
      const tenant = toTenant(await findTenant(request.membership.companyId, tenantId));
      const [leases, payments, applications, linked, invitation] = await Promise.all([
        prisma.lease.findMany({
          where: { tenantId },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            monthlyRentCents: true,
            paymentReference: true,
            unit: {
              select: { id: true, reference: true, site: { select: { id: true, name: true } } },
            },
          },
          orderBy: { startDate: 'desc' },
        }),
        prisma.payment.findMany({
          where: { lease: { tenantId } },
          select: {
            id: true,
            leaseId: true,
            kind: true,
            period: true,
            dueDate: true,
            amountDueCents: true,
            amountPaidCents: true,
            status: true,
            paidAt: true,
            method: true,
          },
          orderBy: { dueDate: 'desc' },
        }),
        prisma.application.findMany({
          where: { tenantId },
          select: {
            id: true,
            status: true,
            mode: true,
            createdAt: true,
            unit: { select: { id: true, reference: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.tenant.count({ where: { id: tenantId, userId: { not: null } } }),
        prisma.tenantInvitation.findFirst({
          where: { tenantId, acceptedAt: null, expiresAt: { gt: new Date() } },
          select: { createdAt: true, expiresAt: true },
          orderBy: { createdAt: 'desc' },
        }),
      ]);
      // Accès au portail : compte rattaché, invitation en cours, ou rien.
      const portal = linked > 0 ? 'LINKED' : invitation ? 'INVITED' : 'NONE';
      return {
        ...tenant,
        leases,
        payments,
        applications,
        portal,
        portalInvitedAt: portal === 'INVITED' ? invitation!.createdAt : null,
      };
    },
  );

  app.patch(
    '/companies/:companyId/tenants/:tenantId',
    { config: { access: WRITE } },
    async (request) => {
      const { tenantId } = request.params as TenantParams;
      const input = parse(tenantUpdateSchema, request.body);
      await findTenant(request.membership.companyId, tenantId);
      try {
        return toTenant(
          await prisma.tenant.update({
            where: { id: tenantId },
            data: input,
            select: tenantSelect,
          }),
        );
      } catch (error) {
        if (isUniqueViolation(error)) throw emailTaken();
        throw error;
      }
    },
  );
};
