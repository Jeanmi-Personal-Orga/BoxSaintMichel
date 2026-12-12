import {
  leaseCreateSchema,
  leaseEndSchema,
  leaseListQuerySchema,
  leaseUpdateSchema,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { openApplication } from '../applications/lifecycle.ts';
import { parisToday } from '../dates.ts';
import { AppError, isUniqueViolation, notFound, parse } from '../errors.ts';
import { leaseDocSelect, sendLeasePdf } from '../leases/document.ts';
import { closeLease, firstPayments, lockUnit, syncUnitStatus, toDay } from '../leases/lifecycle.ts';
import { newPaymentReference } from '../leases/reference.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

type LeaseParams = { companyId: string; leaseId: string };

const leaseSelect = {
  id: true,
  status: true,
  startDate: true,
  endDate: true,
  monthlyRentCents: true,
  depositCents: true,
  paymentDay: true,
  paymentReference: true,
  signatureMode: true,
  signedAt: true,
  createdAt: true,
  unitId: true,
  tenantId: true,
  unit: {
    select: { id: true, reference: true, status: true, site: { select: { id: true, name: true } } },
  },
  tenant: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.LeaseSelect;

const paymentSelect = {
  id: true,
  kind: true,
  period: true,
  dueDate: true,
  amountDueCents: true,
  amountPaidCents: true,
  status: true,
  paidAt: true,
  method: true,
} satisfies Prisma.PaymentSelect;

const alreadyLeased = (reference: string) =>
  new AppError(
    409,
    'UNIT_ALREADY_LEASED',
    `Le box ${reference} a déjà un bail en cours. Terminez-le avant d'en activer un autre.`,
  );
const notDraft = () =>
  new AppError(
    409,
    'LEASE_NOT_DRAFT',
    "Ce bail n'est plus un brouillon : il ne peut plus être modifié ni activé.",
  );
const notActive = () =>
  new AppError(409, 'LEASE_NOT_ACTIVE', "Ce bail n'est pas actif : il ne peut pas être terminé.");

export const leaseRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  async function findLease(companyId: string, leaseId: string) {
    const lease = await prisma.lease.findFirst({
      where: { id: leaseId, unit: { site: { companyId } } },
      select: leaseSelect,
    });
    if (!lease) throw notFound('Bail introuvable.');
    return lease;
  }

  async function withPayments(companyId: string, leaseId: string) {
    const lease = await findLease(companyId, leaseId);
    const payments = await prisma.payment.findMany({
      where: { leaseId },
      select: paymentSelect,
      // Même jour : le dépôt avant le loyer (ordre de l'énumération : RENT, DEPOSIT).
      orderBy: [{ dueDate: 'asc' }, { kind: 'desc' }],
    });
    return { ...lease, payments };
  }

  const audit = (
    tx: Prisma.TransactionClient,
    userId: string,
    companyId: string,
    action: string,
    leaseId: string,
  ) =>
    tx.auditLog.create({
      data: { userId, companyId, action, entityType: 'Lease', entityId: leaseId },
    });

  app.get('/companies/:companyId/leases', { config: { access: READ } }, async (request) => {
    const { status, siteId, tenantId } = parse(leaseListQuerySchema, request.query);
    const leases = await prisma.lease.findMany({
      where: {
        unit: {
          site: { companyId: request.membership.companyId, ...(siteId ? { id: siteId } : {}) },
        },
        ...(status ? { status } : {}),
        ...(tenantId ? { tenantId } : {}),
      },
      select: leaseSelect,
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    });
    return { items: leases, nextCursor: null };
  });

  /** Bail brouillon : le box passe en attente. Loyer et dépôt du box si non précisés. */
  app.post(
    '/companies/:companyId/leases',
    { config: { access: WRITE } },
    async (request, reply) => {
      const input = parse(leaseCreateSchema, request.body);
      const { companyId } = request.membership;
      const [unit, tenant] = await Promise.all([
        prisma.unit.findFirst({
          where: { id: input.unitId, site: { companyId } },
          select: { id: true, reference: true, monthlyRentCents: true, depositCents: true },
        }),
        prisma.tenant.findFirst({ where: { id: input.tenantId, companyId }, select: { id: true } }),
      ]);
      if (!unit) throw notFound('Box introuvable.');
      if (!tenant) throw notFound('Locataire introuvable.');

      const lease = await prisma.$transaction(async (tx) => {
        await lockUnit(tx, unit.id);
        const current = await tx.lease.findFirst({
          where: { unitId: unit.id, status: { in: ['DRAFT', 'ACTIVE'] } },
          select: { status: true },
        });
        if (current) {
          throw new AppError(
            409,
            'UNIT_ALREADY_LEASED',
            current.status === 'ACTIVE'
              ? `Le box ${unit.reference} est déjà loué. Terminez son bail avant d'en créer un autre.`
              : `Le box ${unit.reference} a déjà un bail en brouillon. Modifiez-le ou activez-le.`,
          );
        }
        // Une demande en attente d'un autre candidat garde le box : on décide d'abord de la demande.
        const pending = await tx.application.count({
          where: { unitId: unit.id, tenantId: { not: tenant.id }, ...openApplication() },
        });
        if (pending > 0) {
          throw new AppError(
            409,
            'UNIT_NOT_AVAILABLE',
            `Le box ${unit.reference} a une demande en attente. Acceptez-la ou refusez-la d'abord.`,
          );
        }
        const created = await tx.lease.create({
          data: {
            unitId: unit.id,
            tenantId: tenant.id,
            startDate: toDay(input.startDate),
            endDate: input.endDate ? toDay(input.endDate) : null,
            monthlyRentCents: input.monthlyRentCents ?? unit.monthlyRentCents,
            depositCents: input.depositCents ?? unit.depositCents,
            paymentDay: input.paymentDay,
            paymentReference: await newPaymentReference(tx, unit.reference),
          },
          select: { id: true },
        });
        await syncUnitStatus(tx, unit.id);
        return created;
      });
      reply.code(201);
      return findLease(companyId, lease.id);
    },
  );

  app.get(
    '/companies/:companyId/leases/:leaseId',
    { config: { access: READ } },
    async (request) => {
      const { leaseId } = request.params as LeaseParams;
      return withPayments(request.membership.companyId, leaseId);
    },
  );

  /** Le bail en PDF, tel qu'il est en base (brouillon, en cours ou terminé). */
  app.get(
    '/companies/:companyId/leases/:leaseId/pdf',
    { config: { access: READ } },
    async (request, reply) => {
      const { leaseId } = request.params as LeaseParams;
      const lease = await prisma.lease.findFirst({
        where: { id: leaseId, unit: { site: { companyId: request.membership.companyId } } },
        select: leaseDocSelect,
      });
      if (!lease) throw notFound('Bail introuvable.');
      return sendLeasePdf(reply, lease);
    },
  );

  app.patch(
    '/companies/:companyId/leases/:leaseId',
    { config: { access: WRITE } },
    async (request) => {
      const { leaseId } = request.params as LeaseParams;
      const input = parse(leaseUpdateSchema, request.body);
      const { companyId } = request.membership;
      const lease = await findLease(companyId, leaseId);
      const startDate = input.startDate ? toDay(input.startDate) : lease.startDate;
      const endDate =
        input.endDate === undefined ? lease.endDate : input.endDate && toDay(input.endDate);
      if (endDate && endDate < startDate) {
        throw new AppError(400, 'VALIDATION_ERROR', 'La date de fin doit suivre la date de début.');
      }
      const { count } = await prisma.lease.updateMany({
        where: { id: leaseId, status: 'DRAFT' },
        data: {
          startDate,
          endDate,
          monthlyRentCents: input.monthlyRentCents,
          depositCents: input.depositCents,
          paymentDay: input.paymentDay,
        },
      });
      if (count === 0) throw notDraft();
      return findLease(companyId, leaseId);
    },
  );

  /**
   * Active le bail (signature papier pendant la bêta) : échéances du dépôt et du premier loyer,
   * box occupé. La base refuse un second bail actif sur le box et un second dépôt sur le bail :
   * deux activations simultanées reçoivent un message clair, jamais une erreur 500.
   */
  app.post(
    '/companies/:companyId/leases/:leaseId/activate',
    { config: { access: WRITE } },
    async (request) => {
      const { leaseId } = request.params as LeaseParams;
      const { companyId } = request.membership;
      const lease = await findLease(companyId, leaseId);
      if (lease.status !== 'DRAFT') throw notDraft();

      await prisma.$transaction(async (tx) => {
        const active = await tx.lease.count({ where: { unitId: lease.unitId, status: 'ACTIVE' } });
        if (active > 0) throw alreadyLeased(lease.unit.reference);
        try {
          const { count } = await tx.lease.updateMany({
            where: { id: leaseId, status: 'DRAFT' },
            data: { status: 'ACTIVE', signedAt: lease.signedAt ?? new Date() },
          });
          if (count === 0) throw notDraft();
        } catch (error) {
          if (isUniqueViolation(error)) throw alreadyLeased(lease.unit.reference);
          throw error;
        }
        try {
          await tx.payment.createMany({ data: firstPayments(lease) });
        } catch (error) {
          if (isUniqueViolation(error)) {
            throw new AppError(
              409,
              'DEPOSIT_ALREADY_EXISTS',
              'Les premières échéances de ce bail existent déjà.',
            );
          }
          throw error;
        }
        await syncUnitStatus(tx, lease.unitId);
        await audit(tx, request.userId, companyId, 'LEASE_ACTIVATED', leaseId);
      });
      return withPayments(companyId, leaseId);
    },
  );

  /**
   * Termine un bail actif. Date passée ou du jour : ENDED tout de suite, box libre. Date à venir :
   * le bail reste actif jusque-là, la tâche de 3 h le termine ce jour-là.
   */
  app.post(
    '/companies/:companyId/leases/:leaseId/end',
    { config: { access: WRITE } },
    async (request) => {
      const { leaseId } = request.params as LeaseParams;
      const input = parse(leaseEndSchema, request.body);
      const { companyId } = request.membership;
      const lease = await findLease(companyId, leaseId);
      if (lease.status !== 'ACTIVE') throw notActive();
      const endDate = toDay(input.endDate);
      if (endDate < lease.startDate) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'La date de fin doit suivre la date de début du bail.',
        );
      }

      await prisma.$transaction(async (tx) => {
        if (endDate <= parisToday()) {
          if (!(await closeLease(tx, lease, endDate))) throw notActive();
        } else {
          const { count } = await tx.lease.updateMany({
            where: { id: leaseId, status: 'ACTIVE' },
            data: { endDate },
          });
          if (count === 0) throw notActive();
        }
        await audit(tx, request.userId, companyId, 'LEASE_ENDED', leaseId);
      });
      return findLease(companyId, leaseId);
    },
  );
};
