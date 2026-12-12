import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIME_TYPES,
  DOCUMENT_TYPE_LABELS,
  tenantDocumentQuerySchema,
  tenantMessageSchema,
  tenantProfileSchema,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { hashToken, newSecretToken } from '../auth/tokens.ts';
import { config } from '../config.ts';
import { decrypt, decryptBuffer } from '../crypto.ts';
import { leaseDocSelect, sendLeasePdf } from '../leases/document.ts';
import type { Mailer } from '../emails/mailer.ts';
import {
  tenantDocumentEmail,
  tenantInvitationEmail,
  tenantMessageEmail,
} from '../emails/portal.ts';
import { AppError, notFound, parse, unauthorized } from '../errors.ts';
import { sniffMimeType } from '../files/sniff.ts';
import { type FileStorage, newFileKey } from '../files/storage.ts';
import { parisToday } from '../dates.ts';
import { issueReceipt } from '../payments/receipt.ts';
import { siteAccess } from '../sites/presentation.ts';
import { sendToTenant } from '../emails/store.ts';

const DAY = 24 * 60 * 60 * 1000;
const WRITE = ['OWNER', 'MANAGER'] as const;
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Documents que le locataire retrouve dans son espace (jamais les photos ni les « autres » du propriétaire). */
const VISIBLE_TYPES = [
  'LEASE',
  'INVENTORY',
  'RECEIPT',
  'ID_DOCUMENT',
  'PROOF_OF_ADDRESS',
  'INSURANCE_CERTIFICATE',
  'KBIS',
] as const;

const invalidInvitation = () =>
  new AppError(
    404,
    'INVITATION_INVALID',
    "Cette invitation n'est plus valable. Demandez au propriétaire de vous en envoyer une nouvelle.",
  );

const paymentSelect = {
  id: true,
  leaseId: true,
  kind: true,
  period: true,
  amountDueCents: true,
  amountPaidCents: true,
  dueDate: true,
  paidAt: true,
  method: true,
  status: true,
  receiptNumber: true,
  lease: { select: { unit: { select: { reference: true } } } },
} satisfies Prisma.PaymentSelect;

const presentPayment = (p: Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>) => ({
  id: p.id,
  leaseId: p.leaseId,
  kind: p.kind,
  period: day(p.period),
  amountDueCents: p.amountDueCents,
  amountPaidCents: p.amountPaidCents,
  dueDate: day(p.dueDate)!,
  paidAt: p.paidAt,
  method: p.method,
  status: p.status,
  unitReference: p.lease.unit.reference,
  hasReceipt: p.amountPaidCents > 0,
  receiptNumber: p.receiptNumber,
});

/**
 * Portail locataire (W11) : le locataire ne voit que les baux des fiches rattachées à son compte,
 * toutes sociétés confondues. Côté propriétaire : l'invitation au portail.
 */
export const tenantPortalRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  storage: FileStorage;
  mailer: Mailer;
}> = async (app, { prisma, storage, mailer }) => {
  // Dépôt d'un document par le locataire : le corps est le fichier, 10 Mo au plus.
  app.addContentTypeParser(
    [...DOCUMENT_MIME_TYPES],
    { parseAs: 'buffer', bodyLimit: DOCUMENT_MAX_BYTES },
    (_request, body, done) => done(null, body),
  );

  /** Baux visibles : ceux des fiches locataire du compte, brouillons signés compris. */
  const myLeases = (userId: string): Prisma.LeaseWhereInput => ({ tenant: { userId } });

  // ─── Invitation, côté propriétaire ─────────────────────────────────────────

  /** Invite le locataire au portail ; une nouvelle invitation remplace l'ancienne. */
  app.post(
    '/companies/:companyId/tenants/:tenantId/invite',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const { companyId } = request.membership;
      const tenant = await prisma.tenant.findFirst({
        where: { id: tenantId, companyId },
        select: {
          id: true,
          email: true,
          firstName: true,
          userId: true,
          company: { select: { name: true } },
          leases: {
            where: { status: { in: ['DRAFT', 'ACTIVE'] } },
            select: { unit: { select: { reference: true } } },
          },
        },
      });
      if (!tenant) throw notFound('Locataire introuvable.');
      if (tenant.userId) {
        throw new AppError(
          409,
          'TENANT_ALREADY_LINKED',
          'Ce locataire a déjà accès à son espace locataire.',
        );
      }
      const token = newSecretToken();
      const expiresAt = new Date(Date.now() + config.invitationTtlDays * DAY);
      await prisma.$transaction([
        prisma.tenantInvitation.deleteMany({ where: { tenantId, acceptedAt: null } }),
        prisma.tenantInvitation.create({
          data: { tenantId, tokenHash: hashToken(token), expiresAt },
        }),
      ]);
      await sendToTenant(
        prisma,
        mailer,
        tenantInvitationEmail({
          to: tenant.email,
          companyName: tenant.company.name,
          firstName: tenant.firstName,
          units: tenant.leases.map((l) => l.unit.reference),
          link: `${config.webUrl}/invitation-locataire/${token}`,
        }),
        { companyId, tenantId },
        (error) => request.log.error({ err: error }, 'invitation non rangée'),
      );
      reply.code(201);
      return { portal: 'INVITED', email: tenant.email, expiresAt };
    },
  );

  // ─── Invitation, côté locataire ────────────────────────────────────────────

  async function findInvitation(token: string) {
    const invitation = await prisma.tenantInvitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        acceptedAt: true,
        expiresAt: true,
        tenant: {
          select: {
            id: true,
            email: true,
            firstName: true,
            userId: true,
            company: { select: { name: true } },
            leases: {
              where: { status: { in: ['DRAFT', 'ACTIVE'] } },
              select: { unit: { select: { reference: true } } },
            },
          },
        },
      },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.expiresAt <= new Date() ||
      invitation.tenant.userId
    ) {
      throw invalidInvitation();
    }
    return invitation;
  }

  /** Ce que montre la page d'invitation avant de créer un compte ou de se connecter. */
  app.get('/tenant-invitations/:token', { config: { access: 'public' } }, async (request) => {
    const { tenant } = await findInvitation((request.params as { token: string }).token);
    const account = await prisma.user.count({ where: { email: tenant.email } });
    return {
      email: tenant.email,
      firstName: tenant.firstName,
      companyName: tenant.company.name,
      units: tenant.leases.map((l) => l.unit.reference),
      accountExists: account > 0,
    };
  });

  /**
   * Accepte l'invitation : la fiche locataire est rattachée au compte connecté, qui doit avoir
   * l'adresse invitée (comme pour les membres : ni le jeton seul, ni l'adresse seule).
   */
  app.post('/tenant-invitations/:token/accept', { config: { access: 'user' } }, async (request) => {
    const invitation = await findInvitation((request.params as { token: string }).token);
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { email: true },
    });
    if (!user) throw unauthorized();
    if (user.email !== invitation.tenant.email) {
      throw new AppError(
        403,
        'INVITATION_EMAIL_MISMATCH',
        `Cette invitation a été envoyée à ${invitation.tenant.email}. Connectez-vous avec cette adresse pour l'accepter.`,
      );
    }
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.tenantInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      const linked = await tx.tenant.updateMany({
        where: { id: invitation.tenant.id, userId: null },
        data: { userId: request.userId },
      });
      if (count !== 1 || linked.count !== 1) throw invalidInvitation();
    });
    return { companyName: invitation.tenant.company.name };
  });

  // ─── Portail ───────────────────────────────────────────────────────────────

  const leaseSelect = {
    id: true,
    unitId: true,
    status: true,
    startDate: true,
    endDate: true,
    monthlyRentCents: true,
    depositCents: true,
    paymentDay: true,
    paymentReference: true,
    signedAt: true,
    tenant: { select: { paymentPreference: true } },
    unit: {
      select: {
        reference: true,
        areaM2: true,
        accessCodeEncrypted: true,
        site: {
          select: {
            name: true,
            address: true,
            publicSlug: true,
            isPublic: true,
            accessDays: true,
            accessOpensAt: true,
            accessClosesAt: true,
            documentRequirements: {
              where: { type: 'INSURANCE_CERTIFICATE' },
              select: { id: true },
            },
            company: {
              select: {
                name: true,
                ibanEncrypted: true,
                bic: true,
                memberships: {
                  where: { role: 'OWNER' },
                  select: {
                    user: {
                      select: { firstName: true, lastName: true, email: true, phone: true },
                    },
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
    _count: { select: { payments: { where: { amountPaidCents: { gt: 0 } } } } },
    payments: {
      where: { status: { not: 'PAID' } },
      select: paymentSelect,
      orderBy: { dueDate: 'asc' },
      take: 1,
    },
  } satisfies Prisma.LeaseSelect;

  /**
   * Box dont le locataire a une attestation d'assurance en cours : déposée (demande ou espace),
   * en attente ou validée, et pas expirée.
   */
  async function insuredUnits(userId: string) {
    const documents = await prisma.document.findMany({
      where: {
        type: 'INSURANCE_CERTIFICATE',
        tenant: { userId },
        reviewStatus: { in: ['PENDING', 'VALIDATED'] },
        OR: [{ validUntil: null }, { validUntil: { gte: parisToday() } }],
      },
      select: { unitId: true },
    });
    return new Set(documents.map((d) => d.unitId));
  }

  const presentLease = (
    l: Prisma.LeaseGetPayload<{ select: typeof leaseSelect }>,
    insured: Set<string | null>,
  ) => {
    const { company, documentRequirements, accessDays, accessOpensAt, accessClosesAt, ...site } =
      l.unit.site;
    const owner = company.memberships[0]?.user ?? null;
    const preference = l.tenant.paymentPreference;
    return {
      id: l.id,
      status: l.status,
      startDate: day(l.startDate)!,
      endDate: day(l.endDate),
      monthlyRentCents: l.monthlyRentCents,
      depositCents: l.depositCents,
      paymentDay: l.paymentDay,
      paymentReference: l.paymentReference,
      signedAt: l.signedAt,
      paymentPreference: preference,
      firstPaymentReceived: l._count.payments > 0,
      insuranceNeeded:
        l.status !== 'ENDED' && documentRequirements.length > 0 && !insured.has(l.unitId),
      // Même règle que le suivi de la demande : bail actif et un premier paiement reçu.
      accessCode:
        l.status === 'ACTIVE' && l._count.payments > 0 && l.unit.accessCodeEncrypted
          ? decrypt(l.unit.accessCodeEncrypted)
          : null,
      unit: {
        reference: l.unit.reference,
        areaM2: l.unit.areaM2 === null ? null : Number(l.unit.areaM2),
        site: { ...site, access: siteAccess({ accessDays, accessOpensAt, accessClosesAt }) },
      },
      company: {
        name: company.name,
        contact: owner
          ? {
              name: `${owner.firstName} ${owner.lastName}`,
              email: owner.email,
              phone: owner.phone,
            }
          : null,
        bank:
          preference === 'TRANSFER' && company.ibanEncrypted
            ? { iban: decrypt(company.ibanEncrypted), bic: company.bic }
            : null,
      },
      nextPayment: l.payments[0] ? presentPayment(l.payments[0]) : null,
    };
  };

  /** Ses baux : actifs d'abord, puis brouillons, puis terminés depuis moins d'un an. */
  app.get('/tenant/leases', { config: { access: 'user' } }, async (request) => {
    const leases = await prisma.lease.findMany({
      where: {
        ...myLeases(request.userId),
        OR: [
          { status: { in: ['ACTIVE', 'DRAFT'] } },
          { status: 'ENDED', endDate: { gte: new Date(Date.now() - 365 * DAY) } },
        ],
      },
      select: leaseSelect,
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
    });
    const rank = { ACTIVE: 0, DRAFT: 1, ENDED: 2 } as const;
    const insured = await insuredUnits(request.userId);
    return {
      items: leases
        .sort((a, b) => rank[a.status] - rank[b.status])
        .map((l) => presentLease(l, insured)),
      nextCursor: null,
    };
  });

  app.get('/tenant/leases/:leaseId', { config: { access: 'user' } }, async (request) => {
    const lease = await prisma.lease.findFirst({
      where: { id: (request.params as { leaseId: string }).leaseId, ...myLeases(request.userId) },
      select: leaseSelect,
    });
    if (!lease) throw notFound('Bail introuvable.');
    return presentLease(lease, await insuredUnits(request.userId));
  });

  /** Un de ses baux en PDF, brouillon à signer compris. */
  app.get('/tenant/leases/:leaseId/pdf', { config: { access: 'user' } }, async (request, reply) => {
    const lease = await prisma.lease.findFirst({
      where: { id: (request.params as { leaseId: string }).leaseId, ...myLeases(request.userId) },
      select: leaseDocSelect,
    });
    if (!lease) throw notFound('Bail introuvable.');
    return sendLeasePdf(reply, lease);
  });

  /** Ses échéances échues ou du mois à venir, les plus récentes d'abord. */
  app.get('/tenant/payments', { config: { access: 'user' } }, async (request) => {
    const payments = await prisma.payment.findMany({
      where: {
        lease: myLeases(request.userId),
        dueDate: { lte: new Date(Date.now() + 40 * DAY) },
      },
      select: paymentSelect,
      orderBy: [{ dueDate: 'desc' }, { kind: 'desc' }],
    });
    return { items: payments.map(presentPayment), nextCursor: null };
  });

  /** Quittance ou reçu d'une de ses échéances, émis s'il manque. */
  app.get(
    '/tenant/payments/:paymentId/receipt',
    { config: { access: 'user' } },
    async (request, reply) => {
      const { paymentId } = request.params as { paymentId: string };
      const payment = await prisma.payment.findFirst({
        where: { id: paymentId, lease: myLeases(request.userId) },
        select: {
          amountPaidCents: true,
          receiptDocument: { select: { fileKey: true } },
          lease: { select: { unit: { select: { reference: true } } } },
        },
      });
      if (!payment) throw notFound('Échéance introuvable.');
      if (payment.amountPaidCents === 0) {
        throw notFound('Aucun paiement reçu sur cette échéance : pas encore de quittance.');
      }
      const pdf = payment.receiptDocument
        ? await storage.get(payment.receiptDocument.fileKey)
        : (await issueReceipt(prisma, storage, paymentId))?.pdf;
      if (!pdf) throw notFound('Aucun paiement reçu sur cette échéance.');
      const { receiptNumber } = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: { receiptNumber: true },
      });
      const name = `${receiptNumber ?? 'recu'}-${payment.lease.unit.reference}.pdf`;
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `attachment; filename="${name}"`)
        .header('cache-control', 'private, no-store')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(pdf);
    },
  );

  /** Documents de ses baux, pièces qu'il a déposées, et tout ce qu'il a envoyé lui-même. */
  const myDocuments = (userId: string): Prisma.DocumentWhereInput => ({
    OR: [
      {
        type: { in: [...VISIBLE_TYPES] },
        OR: [{ lease: myLeases(userId) }, { tenant: { userId } }],
      },
      { uploadedById: userId, tenant: { userId } },
    ],
  });

  app.get('/tenant/documents', { config: { access: 'user' } }, async (request) => {
    const documents = await prisma.document.findMany({
      where: myDocuments(request.userId),
      select: {
        id: true,
        type: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
        applicationId: true,
        uploadedById: true,
        reviewStatus: true,
        validUntil: true,
        lease: {
          select: { unit: { select: { reference: true, site: { select: { name: true } } } } },
        },
        application: {
          select: { unit: { select: { reference: true, site: { select: { name: true } } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: documents.map((d) => {
        const unit = d.lease?.unit ?? d.application?.unit ?? null;
        return {
          id: d.id,
          type: d.type,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          createdAt: d.createdAt,
          unitReference: unit?.reference ?? null,
          siteName: unit?.site.name ?? null,
          sentByMe: d.uploadedById === request.userId,
          reviewStatus: d.reviewStatus,
          validUntil: day(d.validUntil),
        };
      }),
      nextCursor: null,
    };
  });

  app.get(
    '/tenant/documents/:documentId/file',
    { config: { access: 'user' } },
    async (request, reply) => {
      const { documentId } = request.params as { documentId: string };
      const document = await prisma.document.findFirst({
        where: { id: documentId, ...myDocuments(request.userId) },
        select: { id: true, type: true, mimeType: true, fileKey: true, isEncrypted: true },
      });
      if (!document) throw notFound('Document introuvable.');
      let stored: Buffer;
      try {
        stored = await storage.get(document.fileKey);
      } catch (error) {
        request.log.error({ err: error, documentId }, 'fichier du document absent du stockage');
        throw notFound('Le fichier de ce document est introuvable.');
      }
      const extension =
        document.mimeType === 'application/pdf' ? 'pdf' : document.mimeType.split('/')[1];
      const name = `${document.type.toLowerCase().replaceAll('_', '-')}-${document.id.slice(0, 8)}.${extension}`;
      return reply
        .header('content-type', document.mimeType)
        .header('content-disposition', `attachment; filename="${name}"`)
        .header('cache-control', 'private, no-store')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(document.isEncrypted ? decryptBuffer(stored) : stored);
    },
  );

  /**
   * Le locataire dépose un document pour un de ses baux en cours (W17) : son attestation
   * d'assurance, avec sa date de fin, ou un autre document. Il passe en revue chez le
   * propriétaire, prévenu par email. Une attestation pas encore validée est remplacée par la
   * nouvelle ; celle déjà validée reste, jusqu'à la validation de la suivante.
   */
  app.post('/tenant/documents', { config: { access: 'user' } }, async (request, reply) => {
    const query = parse(tenantDocumentQuerySchema, request.query);
    const lease = await prisma.lease.findFirst({
      where: {
        id: query.leaseId,
        status: { in: ['DRAFT', 'ACTIVE'] },
        ...myLeases(request.userId),
      },
      select: {
        id: true,
        unitId: true,
        tenantId: true,
        tenant: { select: { firstName: true, lastName: true } },
        unit: {
          select: { reference: true, siteId: true, site: { select: { companyId: true } } },
        },
      },
    });
    if (!lease) throw notFound('Bail introuvable.');
    if (query.type === 'INSURANCE_CERTIFICATE' && !query.validUntil) {
      const message = 'Indiquez jusqu’à quand l’attestation est valable.';
      throw new AppError(400, 'VALIDATION_ERROR', message, [{ path: 'validUntil', message }]);
    }
    const validUntil = query.validUntil ? new Date(`${query.validUntil}T00:00:00.000Z`) : null;
    if (validUntil && validUntil < parisToday()) {
      const message = 'Cette attestation a expiré. Envoyez celle de l’année en cours.';
      throw new AppError(400, 'DOCUMENT_EXPIRED', message, [{ path: 'validUntil', message }]);
    }
    const file = Buffer.isBuffer(request.body) ? request.body : null;
    const mimeType = file ? sniffMimeType(file) : null;
    if (!file || !mimeType) {
      throw new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Envoyez un PDF ou une photo (JPEG, PNG ou WebP).',
      );
    }

    const companyId = lease.unit.site.companyId;
    const replaced = await prisma.document.findMany({
      where: {
        leaseId: lease.id,
        type: query.type,
        uploadedById: request.userId,
        reviewStatus: { in: ['PENDING', 'REJECTED'] },
      },
      select: { id: true, fileKey: true },
    });
    const fileKey = newFileKey();
    await storage.put(fileKey, file);
    let document;
    try {
      document = await prisma.$transaction(async (tx) => {
        if (query.type !== 'OTHER') {
          await tx.document.deleteMany({ where: { id: { in: replaced.map((d) => d.id) } } });
        }
        return tx.document.create({
          data: {
            companyId,
            siteId: lease.unit.siteId,
            unitId: lease.unitId,
            leaseId: lease.id,
            tenantId: lease.tenantId,
            type: query.type,
            fileKey,
            mimeType,
            sizeBytes: file.length,
            uploadedById: request.userId,
            reviewStatus: 'PENDING',
            validUntil,
          },
          select: { id: true, type: true, mimeType: true, sizeBytes: true, createdAt: true },
        });
      });
    } catch (error) {
      await storage.delete(fileKey);
      throw error;
    }
    if (query.type !== 'OTHER') await Promise.all(replaced.map((d) => storage.delete(d.fileKey)));

    // Le propriétaire et le gestionnaire sont prévenus ; un échec d'email n'annule pas le dépôt.
    const deciders = await prisma.membership.findMany({
      where: { companyId, role: { in: ['OWNER', 'MANAGER'] } },
      select: { user: { select: { email: true } } },
    });
    const tenantName = `${lease.tenant.firstName} ${lease.tenant.lastName}`;
    await Promise.all(
      deciders.map(({ user }) =>
        mailer
          .send(
            tenantDocumentEmail({
              to: user.email,
              tenantName,
              unitReference: lease.unit.reference,
              documentLabel: DOCUMENT_TYPE_LABELS[query.type],
              validUntil,
              link: `${config.webUrl}/gestion/${companyId}/box/${lease.unitId}`,
            }),
          )
          .catch((error: unknown) =>
            request.log.error({ err: error }, 'email de document non envoyé'),
          ),
      ),
    );
    reply.code(201);
    return {
      ...document,
      unitReference: lease.unit.reference,
      reviewStatus: 'PENDING' as const,
      validUntil: day(validUntil),
    };
  });

  /** Téléphone (compte et fiches) et préférence de paiement (fiches). */
  app.patch('/tenant/profile', { config: { access: 'user' } }, async (request) => {
    const input = parse(tenantProfileSchema, request.body);
    const tenants = await prisma.tenant.count({ where: { userId: request.userId } });
    if (tenants === 0) {
      throw new AppError(
        409,
        'TENANT_NOT_LINKED',
        "Votre compte n'est rattaché à aucun bail pour l'instant.",
      );
    }
    await prisma.$transaction([
      ...(input.phone !== undefined
        ? [prisma.user.update({ where: { id: request.userId }, data: { phone: input.phone } })]
        : []),
      prisma.tenant.updateMany({ where: { userId: request.userId }, data: input }),
    ]);
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.userId },
      select: { phone: true, tenantProfiles: { select: { paymentPreference: true }, take: 1 } },
    });
    return { phone: user.phone, paymentPreference: user.tenantProfiles[0]!.paymentPreference };
  });

  /**
   * Écrit au propriétaire : le message est rangé dans les emails de la société (entrant, rattaché
   * au box et au locataire) et envoyé au propriétaire et au gestionnaire, réponse au locataire.
   */
  app.post('/tenant/messages', { config: { access: 'user' } }, async (request, reply) => {
    const input = parse(tenantMessageSchema, request.body);
    const lease = await prisma.lease.findFirst({
      where: { id: input.leaseId, ...myLeases(request.userId) },
      select: {
        unitId: true,
        unit: { select: { reference: true } },
        tenant: {
          select: { id: true, email: true, firstName: true, lastName: true, companyId: true },
        },
      },
    });
    if (!lease) throw notFound('Bail introuvable.');
    const { tenant } = lease;
    const deciders = await prisma.membership.findMany({
      where: { companyId: tenant.companyId, role: { in: ['OWNER', 'MANAGER'] } },
      select: { user: { select: { email: true } } },
    });
    const message = await prisma.emailMessage.create({
      data: {
        companyId: tenant.companyId,
        unitId: lease.unitId,
        tenantId: tenant.id,
        direction: 'IN',
        fromAddress: tenant.email,
        toAddress: deciders.map((d) => d.user.email).join(', '),
        subject: input.subject,
        bodyText: input.body,
      },
      select: { id: true, subject: true, receivedAt: true },
    });
    const tenantName = `${tenant.firstName} ${tenant.lastName}`;
    await Promise.all(
      deciders.map((d) =>
        mailer
          .send(
            tenantMessageEmail({
              to: d.user.email,
              replyTo: tenant.email,
              tenantName,
              unitReference: lease.unit.reference,
              subject: input.subject,
              body: input.body,
              link: `${config.webUrl}/gestion/${tenant.companyId}/locataires/${tenant.id}`,
            }),
          )
          .catch((error: unknown) => request.log.error({ err: error }, 'email non envoyé')),
      ),
    );
    reply.code(201);
    return message;
  });
};
