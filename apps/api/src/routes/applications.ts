import { applicationListQuerySchema } from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import {
  applicationExpiresAt,
  closeApplication,
  openApplication,
  releaseUnitIfIdle,
  scheduleDocumentDeletion,
} from '../applications/lifecycle.ts';
import { config } from '../config.ts';
import { parisToday } from '../dates.ts';
import { applicationAcceptedEmail, applicationRejectedEmail } from '../emails/applications.ts';
import type { Mailer } from '../emails/mailer.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { newPaymentReference } from '../leases/reference.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

type ApplicationParams = { companyId: string; applicationId: string };

const applicationSelect = {
  id: true,
  status: true,
  mode: true,
  message: true,
  desiredStartDate: true,
  usage: true,
  createdAt: true,
  decidedAt: true,
  unitId: true,
  unit: {
    select: {
      id: true,
      reference: true,
      monthlyRentCents: true,
      depositCents: true,
      site: { select: { id: true, name: true, publicSlug: true } },
    },
  },
  tenant: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      isProfessional: true,
    },
  },
} satisfies Prisma.ApplicationSelect;

/** Date d'entrée souhaitée en jour seul (AAAA-MM-JJ), comme les dates de bail. */
const withDay = <T extends object>(a: T) =>
  'desiredStartDate' in a && a.desiredStartDate instanceof Date
    ? { ...a, desiredStartDate: a.desiredStartDate.toISOString().slice(0, 10) }
    : a;

const withExpiry = <T extends { createdAt: Date; status: string }>(a: T) => ({
  ...withDay(a),
  expiresAt: a.status === 'PENDING' ? applicationExpiresAt(a.createdAt) : null,
});

const notPending = () =>
  new AppError(409, 'APPLICATION_NOT_PENDING', "Cette demande n'est plus en attente.");

export const applicationRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
}> = async (app, { prisma, mailer }) => {
  async function findApplication(companyId: string, applicationId: string) {
    const application = await prisma.application.findFirst({
      where: { id: applicationId, tenant: { companyId } },
      select: applicationSelect,
    });
    if (!application) throw notFound('Demande introuvable.');
    return withDay(application);
  }

  /** Un email non parti n'annule pas la décision : elle est enregistrée et visible dans l'app. */
  const sendQuietly = (
    log: { error: (o: object, m: string) => void },
    message: Parameters<Mailer['send']>[0],
  ) =>
    mailer.send(message).catch((error: unknown) => log.error({ err: error }, 'email non envoyé'));

  // ─── Côté société ──────────────────────────────────────────────────────────

  app.get('/companies/:companyId/applications', { config: { access: READ } }, async (request) => {
    const { status } = parse(applicationListQuerySchema, request.query);
    const applications = await prisma.application.findMany({
      where: { tenant: { companyId: request.membership.companyId }, ...(status ? { status } : {}) },
      select: applicationSelect,
      orderBy: { createdAt: 'desc' },
    });
    return { items: applications.map(withExpiry), nextCursor: null };
  });

  /** Détail avec les pièces du candidat : propriétaire et gestionnaire seulement. */
  app.get(
    '/companies/:companyId/applications/:applicationId',
    { config: { access: WRITE } },
    async (request) => {
      const { applicationId } = request.params as ApplicationParams;
      const application = await findApplication(request.membership.companyId, applicationId);
      const documents = await prisma.document.findMany({
        where: { applicationId },
        select: {
          id: true,
          type: true,
          mimeType: true,
          sizeBytes: true,
          reviewStatus: true,
          validUntil: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      });
      return { ...withExpiry(application), documents };
    },
  );

  /**
   * Accepte : la demande passe en ACCEPTED, un bail brouillon est créé (le box reste en attente
   * jusqu'à l'activation du bail), le candidat est prévenu. Refusé tant qu'une pièce n'est pas validée.
   */
  app.post(
    '/companies/:companyId/applications/:applicationId/accept',
    { config: { access: WRITE } },
    async (request) => {
      const { applicationId } = request.params as ApplicationParams;
      const { companyId } = request.membership;
      const application = await findApplication(companyId, applicationId);

      const lease = await prisma.$transaction(async (tx) => {
        const unvalidated = await tx.document.count({
          where: { applicationId, reviewStatus: { in: ['PENDING', 'REJECTED'] } },
        });
        if (unvalidated > 0) {
          throw new AppError(
            409,
            'DOCUMENTS_NOT_VALIDATED',
            `${unvalidated} pièce${unvalidated > 1 ? 's' : ''} du candidat ${unvalidated > 1 ? 'ne sont pas validées' : "n'est pas validée"}. Validez-les avant d'accepter la demande.`,
          );
        }
        const now = new Date();
        const { count } = await tx.application.updateMany({
          where: { id: applicationId, ...openApplication(now) },
          data: { status: 'ACCEPTED', decidedAt: now, decidedById: request.userId },
        });
        if (count === 0) throw notPending();
        return tx.lease.create({
          data: {
            unitId: application.unitId,
            tenantId: application.tenant.id,
            startDate: parisToday(now),
            monthlyRentCents: application.unit.monthlyRentCents,
            depositCents: application.unit.depositCents,
            paymentReference: await newPaymentReference(tx, application.unit.reference),
          },
          select: {
            id: true,
            status: true,
            startDate: true,
            monthlyRentCents: true,
            depositCents: true,
            paymentReference: true,
          },
        });
      });

      const company = await prisma.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { name: true },
      });
      await sendQuietly(
        request.log,
        applicationAcceptedEmail({
          to: application.tenant.email,
          unitReference: application.unit.reference,
          companyName: company.name,
          paymentReference: lease.paymentReference,
        }),
      );
      return { ...(await findApplication(companyId, applicationId)), expiresAt: null, lease };
    },
  );

  /** Refuse : le box redevient libre, les pièces sont supprimées dans 30 jours, le candidat est prévenu. */
  app.post(
    '/companies/:companyId/applications/:applicationId/reject',
    { config: { access: WRITE } },
    async (request) => {
      const { applicationId } = request.params as ApplicationParams;
      const { companyId } = request.membership;
      const application = await findApplication(companyId, applicationId);
      const closed = await prisma.$transaction((tx) =>
        closeApplication(tx, application, 'REJECTED', request.userId),
      );
      if (!closed) throw notPending();
      await sendQuietly(
        request.log,
        applicationRejectedEmail({
          to: application.tenant.email,
          unitReference: application.unit.reference,
          siteName: application.unit.site.name,
          siteLink: `${config.webUrl}/sites/${application.unit.site.publicSlug}`,
        }),
      );
      return { ...(await findApplication(companyId, applicationId)), expiresAt: null };
    },
  );

  // ─── Côté candidat ─────────────────────────────────────────────────────────

  /** Ses demandes, toutes sociétés confondues. */
  app.get('/me/applications', { config: { access: 'user' } }, async (request) => {
    const applications = await prisma.application.findMany({
      where: { tenant: { userId: request.userId } },
      select: {
        id: true,
        status: true,
        mode: true,
        createdAt: true,
        decidedAt: true,
        unit: {
          select: {
            id: true,
            reference: true,
            monthlyRentCents: true,
            site: { select: { name: true, publicSlug: true, company: { select: { name: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { items: applications.map(withExpiry), nextCursor: null };
  });

  /**
   * Annule sa demande, en attente ou acceptée tant que le bail n'est que brouillon ;
   * le box redevient libre.
   */
  app.post(
    '/me/applications/:applicationId/cancel',
    { config: { access: 'user' } },
    async (request) => {
      const { applicationId } = request.params as { applicationId: string };
      const application = await prisma.application.findFirst({
        where: { id: applicationId, tenant: { userId: request.userId } },
        select: { id: true, unitId: true, tenantId: true, status: true },
      });
      if (!application) throw notFound('Demande introuvable.');

      const cancelled = await prisma.$transaction(async (tx) => {
        if (application.status === 'PENDING') {
          return closeApplication(tx, application, 'CANCELLED');
        }
        if (application.status !== 'ACCEPTED') return false;
        // Acceptée : le bail brouillon part avec elle, s'il n'a encore ni échéance ni signature.
        const draft = {
          unitId: application.unitId,
          tenantId: application.tenantId,
          status: 'DRAFT' as const,
        };
        const leases = await tx.lease.findMany({
          where: { ...draft, signedAt: null, payments: { none: {} } },
          select: { id: true },
        });
        if (leases.length === 0) return false;
        const { count } = await tx.application.updateMany({
          where: { id: application.id, status: 'ACCEPTED' },
          data: { status: 'CANCELLED' },
        });
        if (count === 0) return false;
        await tx.lease.deleteMany({ where: { id: { in: leases.map((l) => l.id) } } });
        await releaseUnitIfIdle(tx, application.unitId);
        await scheduleDocumentDeletion(tx, application.id);
        return true;
      });
      if (!cancelled) {
        throw new AppError(
          409,
          'APPLICATION_NOT_PENDING',
          'Cette demande ne peut plus être annulée.',
        );
      }
      return { id: application.id, status: 'CANCELLED' };
    },
  );
};
