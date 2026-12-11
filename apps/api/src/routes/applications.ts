import {
  applicationListQuerySchema,
  DOCUMENT_TYPE_LABELS,
  leaseSignSchema,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import {
  applicationExpiresAt,
  closeApplication,
  openApplication,
  releaseUnitIfIdle,
  scheduleDocumentDeletion,
} from '../applications/lifecycle.ts';
import { askedDocuments } from '../applications/documents.ts';
import { config } from '../config.ts';
import { decrypt } from '../crypto.ts';
import { parisToday } from '../dates.ts';
import {
  applicationAcceptedEmail,
  applicationRejectedEmail,
  leaseSignedEmail,
} from '../emails/applications.ts';
import type { Mailer } from '../emails/mailer.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { newPaymentReference } from '../leases/reference.ts';
import { sendToTenant } from '../emails/store.ts';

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

/** « lucas  MOREAU » = « Lucas Moreau » ; accents ignorés. */
const normalizeName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();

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
    /** Email au candidat : rangé dans les emails de la société (W12). */
    filing?: { companyId: string; unitId: string; tenantId: string },
  ) =>
    (filing
      ? sendToTenant(prisma, mailer, message, filing, (error) =>
          log.error({ err: error }, 'email non rangé'),
        )
      : mailer.send(message)
    ).catch((error: unknown) => log.error({ err: error }, 'email non envoyé'));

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
      const requests = await prisma.documentRequest.findMany({
        where: { applicationId },
        select: {
          id: true,
          documentType: true,
          reason: true,
          message: true,
          dueAt: true,
          status: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      const asked = await askedDocuments(prisma, application.unit.site.id);
      return {
        ...withExpiry(application),
        documents: documents.map((d) => ({
          ...d,
          validUntil: d.validUntil ? d.validUntil.toISOString().slice(0, 10) : null,
        })),
        documentRequests: requests,
        askedDocuments: asked,
      };
    },
  );

  /**
   * Accepte : la demande passe en ACCEPTED, un bail brouillon est créé (le box reste en attente
   * jusqu'à l'activation du bail), le candidat est prévenu. Refusé tant qu'une pièce exigée manque
   * ou qu'une pièce n'est pas validée.
   */
  app.post(
    '/companies/:companyId/applications/:applicationId/accept',
    { config: { access: WRITE } },
    async (request) => {
      const { applicationId } = request.params as ApplicationParams;
      const { companyId } = request.membership;
      const application = await findApplication(companyId, applicationId);

      const lease = await prisma.$transaction(async (tx) => {
        // Une demande close ou expirée le dit d'abord, avant de parler des pièces.
        const open = await tx.application.count({
          where: { id: applicationId, ...openApplication(new Date()) },
        });
        if (open === 0) throw notPending();
        // Pièces exigées avant la décision (la pièce d'identité toujours) : elles doivent être là.
        const required = (await askedDocuments(tx, application.unit.site.id)).filter(
          (d) => d.isRequired,
        );
        const received = new Set(
          (
            await tx.document.findMany({
              where: { applicationId, type: { in: required.map((d) => d.type) } },
              select: { type: true },
            })
          ).map((d) => d.type),
        );
        const missing = required.filter((d) => !received.has(d.type));
        if (missing.length > 0) {
          const names = missing.map((d) => DOCUMENT_TYPE_LABELS[d.type].toLowerCase()).join(', ');
          throw new AppError(
            409,
            'DOCUMENTS_MISSING',
            `Il manque ${missing.length > 1 ? 'des pièces exigées' : 'une pièce exigée'} : ${names}. Le candidat doit ${missing.length > 1 ? 'les' : "l'"}envoyer avant que vous acceptiez la demande.`,
          );
        }
        const unvalidated = await tx.document.count({
          where: { applicationId, reviewStatus: { in: ['PENDING', 'REJECTED'] } },
        });
        if (unvalidated > 0) {
          throw new AppError(
            409,
            'DOCUMENTS_NOT_VALIDATED',
            `${unvalidated} pièce${unvalidated > 1 ? 's' : ''} du candidat ${unvalidated > 1 ? 'ne sont pas validées' : "n'est pas validée"}. Validez-${unvalidated > 1 ? 'les' : 'la'} avant d'accepter la demande.`,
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
            // Entrée souhaitée par le candidat si elle est encore à venir, sinon aujourd'hui.
            startDate:
              application.desiredStartDate &&
              new Date(`${application.desiredStartDate}T00:00:00.000Z`) > parisToday(now)
                ? new Date(`${application.desiredStartDate}T00:00:00.000Z`)
                : parisToday(now),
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
          leaseLink: `${config.webUrl}/espace/bail/${lease.id}`,
        }),
        { companyId, unitId: application.unit.id, tenantId: application.tenant.id },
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
      const company = await prisma.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { name: true },
      });
      await sendQuietly(
        request.log,
        applicationRejectedEmail({
          to: application.tenant.email,
          companyName: company.name,
          unitReference: application.unit.reference,
          siteName: application.unit.site.name,
          siteLink: `${config.webUrl}/sites/${application.unit.site.publicSlug}`,
        }),
        { companyId, unitId: application.unit.id, tenantId: application.tenant.id },
      );
      return { ...(await findApplication(companyId, applicationId)), expiresAt: null };
    },
  );

  // ─── Côté candidat ─────────────────────────────────────────────────────────

  /**
   * Ses demandes, toutes sociétés confondues, avec ce qu'il faut pour les suivre : le box, la
   * société et son contact, le mode de paiement choisi et, une fois acceptée, le bail.
   */
  app.get('/me/applications', { config: { access: 'user' } }, async (request) => {
    const applications = await prisma.application.findMany({
      where: { tenant: { userId: request.userId } },
      select: {
        id: true,
        status: true,
        mode: true,
        desiredStartDate: true,
        usage: true,
        createdAt: true,
        decidedAt: true,
        documentsConsentAt: true,
        unitId: true,
        documents: {
          where: { reviewStatus: { not: null } },
          select: {
            id: true,
            type: true,
            reviewStatus: true,
            validUntil: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        documentRequests: {
          select: {
            id: true,
            documentType: true,
            reason: true,
            message: true,
            dueAt: true,
            status: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        tenant: {
          select: { id: true, firstName: true, lastName: true, paymentPreference: true },
        },
        unit: {
          select: {
            id: true,
            reference: true,
            areaM2: true,
            monthlyRentCents: true,
            depositCents: true,
            site: {
              select: {
                id: true,
                name: true,
                address: true,
                publicSlug: true,
                company: {
                  select: {
                    name: true,
                    ibanEncrypted: true,
                    bic: true,
                    memberships: {
                      where: { role: 'OWNER' },
                      select: {
                        user: { select: { firstName: true, lastName: true, email: true } },
                      },
                      orderBy: { createdAt: 'asc' },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    // Bail de chaque demande acceptée : celui du même box et du même locataire, le plus récent.
    const accepted = applications.filter((a) => a.status === 'ACCEPTED');
    const leases =
      accepted.length === 0
        ? []
        : await prisma.lease.findMany({
            where: {
              OR: accepted.map((a) => ({ unitId: a.unitId, tenantId: a.tenant.id })),
            },
            select: {
              id: true,
              unitId: true,
              tenantId: true,
              status: true,
              startDate: true,
              monthlyRentCents: true,
              depositCents: true,
              paymentDay: true,
              paymentReference: true,
              signatureMode: true,
              signedAt: true,
              unit: { select: { accessCodeEncrypted: true } },
              _count: { select: { payments: { where: { amountPaidCents: { gt: 0 } } } } },
            },
            orderBy: { createdAt: 'desc' },
          });
    const siteIds = [...new Set(applications.map((a) => a.unit.site.id))];
    const asked = new Map(
      await Promise.all(siteIds.map(async (id) => [id, await askedDocuments(prisma, id)] as const)),
    );
    const items = applications.map(
      ({ unitId, tenant, unit, documents, documentRequests, documentsConsentAt, ...a }) => {
        const { company, id: siteId, ...site } = unit.site;
        const owner = company.memberships[0]?.user ?? null;
        const lease =
          a.status === 'ACCEPTED'
            ? (leases.find((l) => l.unitId === unitId && l.tenantId === tenant.id) ?? null)
            : null;
        return {
          ...withExpiry(a),
          paymentPreference: tenant.paymentPreference,
          tenant: { firstName: tenant.firstName, lastName: tenant.lastName },
          unit: {
            id: unit.id,
            reference: unit.reference,
            areaM2: unit.areaM2 === null ? null : Number(unit.areaM2),
            monthlyRentCents: unit.monthlyRentCents,
            depositCents: unit.depositCents,
            site,
          },
          company: {
            name: company.name,
            // Coordonnées bancaires pour un virement, une fois le bail créé.
            bank:
              lease && tenant.paymentPreference === 'TRANSFER' && company.ibanEncrypted
                ? { iban: decrypt(company.ibanEncrypted), bic: company.bic }
                : null,
            contact: owner
              ? { name: `${owner.firstName} ${owner.lastName}`, email: owner.email }
              : null,
          },
          documents: {
            asked: asked.get(siteId) ?? [],
            consentAt: documentsConsentAt,
            items: documents.map((d) => ({
              ...d,
              validUntil: d.validUntil ? d.validUntil.toISOString().slice(0, 10) : null,
            })),
            requests: documentRequests,
          },
          lease: lease && {
            id: lease.id,
            status: lease.status,
            startDate: lease.startDate.toISOString().slice(0, 10),
            monthlyRentCents: lease.monthlyRentCents,
            depositCents: lease.depositCents,
            paymentDay: lease.paymentDay,
            paymentReference: lease.paymentReference,
            signatureMode: lease.signatureMode,
            signedAt: lease.signedAt,
            firstPaymentReceived: lease._count.payments > 0,
            // Le code n'est donné qu'une fois le bail actif et un premier paiement reçu.
            accessCode:
              lease.status === 'ACTIVE' &&
              lease._count.payments > 0 &&
              lease.unit.accessCodeEncrypted
                ? decrypt(lease.unit.accessCodeEncrypted)
                : null,
          },
        };
      },
    );
    return { items, nextCursor: null };
  });

  /**
   * Signature du bail brouillon par le candidat, simulée pendant la bêta : le nom saisi doit être
   * celui de la fiche ; la date et le nom sont gardés avec le bail (mode SIMULATED). Le
   * propriétaire active ensuite le bail, ce qui crée les premières échéances.
   */
  app.post(
    '/me/applications/:applicationId/sign',
    { config: { access: 'user' } },
    async (request) => {
      const { applicationId } = request.params as { applicationId: string };
      const { fullName } = parse(leaseSignSchema, request.body);
      const application = await prisma.application.findFirst({
        where: { id: applicationId, tenant: { userId: request.userId } },
        select: { status: true, unitId: true, tenantId: true },
      });
      if (!application) throw notFound('Demande introuvable.');
      // Bail préparé à l'acceptation : même box, même locataire, le plus récent.
      const lease =
        application.status !== 'ACCEPTED'
          ? null
          : await prisma.lease.findFirst({
              where: { unitId: application.unitId, tenantId: application.tenantId },
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                status: true,
                signedAt: true,
                tenant: { select: { id: true, firstName: true, lastName: true, companyId: true } },
                unit: { select: { reference: true, site: { select: { name: true } } } },
              },
            });
      if (!lease) {
        throw new AppError(
          409,
          'APPLICATION_NOT_ACCEPTED',
          'Le bail est à signer une fois la demande acceptée.',
        );
      }

      if (lease.status !== 'DRAFT' || lease.signedAt) {
        throw new AppError(409, 'LEASE_NOT_DRAFT', 'Ce bail est déjà signé.');
      }
      const expected = `${lease.tenant.firstName} ${lease.tenant.lastName}`;
      if (normalizeName(fullName) !== normalizeName(expected)) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `Écrivez votre nom tel qu'il figure sur le bail : ${expected}.`,
          [
            {
              path: 'fullName',
              message: `Écrivez votre nom tel qu'il figure sur le bail : ${expected}.`,
            },
          ],
        );
      }
      const signedAt = new Date();
      const { count } = await prisma.lease.updateMany({
        where: { id: lease.id, status: 'DRAFT', signedAt: null },
        data: { signedAt, signatureMode: 'SIMULATED' },
      });
      if (count !== 1) throw new AppError(409, 'LEASE_NOT_DRAFT', 'Ce bail est déjà signé.');
      await prisma.auditLog.create({
        data: {
          userId: request.userId,
          companyId: lease.tenant.companyId,
          action: 'LEASE_SIGNED',
          entityType: 'Lease',
          entityId: lease.id,
        },
      });
      const deciders = await prisma.membership.findMany({
        where: { companyId: lease.tenant.companyId, role: { in: ['OWNER', 'MANAGER'] } },
        select: { user: { select: { email: true } } },
      });
      await Promise.all(
        deciders.map(({ user }) =>
          sendQuietly(
            request.log,
            leaseSignedEmail({
              to: user.email,
              unitReference: lease.unit.reference,
              siteName: lease.unit.site.name,
              tenantName: expected,
              link: `${config.webUrl}/gestion/${lease.tenant.companyId}/locataires/${lease.tenant.id}`,
            }),
          ),
        ),
      );
      return { id: lease.id, signatureMode: 'SIMULATED', signedAt };
    },
  );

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
