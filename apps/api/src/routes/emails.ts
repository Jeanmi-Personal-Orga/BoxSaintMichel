import { timingSafeEqual } from 'node:crypto';
import {
  emailFileSchema,
  emailListQuerySchema,
  emailSendSchema,
  INBOUND_MAX_BYTES,
  inboundEmailSchema,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { config } from '../config.ts';
import { mail } from '../emails/applications.ts';
import {
  discard,
  fileAttachments,
  sortAttachments,
  storeAttachments,
} from '../emails/attachments.ts';
import type { Mailer } from '../emails/mailer.ts';
import { sendToTenant } from '../emails/store.ts';
import { AppError, isUniqueViolation, notFound, parse } from '../errors.ts';
import { visibleTo } from '../files/documents.ts';
import type { FileStorage } from '../files/storage.ts';

/** Les emails sont réservés à ceux qui gèrent (spécification) : pas l'associé. */
const MANAGE = ['OWNER', 'MANAGER'] as const;
const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const PAGE = 50;

const emailSelect = {
  id: true,
  direction: true,
  fromAddress: true,
  toAddress: true,
  subject: true,
  bodyText: true,
  receivedAt: true,
  unit: { select: { id: true, reference: true, site: { select: { id: true, name: true } } } },
  tenant: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { attachments: true } },
} satisfies Prisma.EmailMessageSelect;
type EmailRow = Prisma.EmailMessageGetPayload<{ select: typeof emailSelect }>;

const excerpt = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 140 ? `${line.slice(0, 139)}…` : line;
};
const listItem = ({ bodyText, _count, ...e }: EmailRow) => ({
  ...e,
  excerpt: excerpt(bodyText),
  attachmentCount: _count.attachments,
});

/** « Thomas Leroy <Thomas@Mail.fr> » → « thomas@mail.fr ». */
export const bareAddress = (value: string) =>
  (value.match(/<([^>]+)>/)?.[1] ?? value).trim().toLowerCase();

const sameSecret = (given: string | undefined, expected: string) => {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Emails rangés (W12) : reçus sur l'adresse dédiée de la société et envoyés aux locataires,
 * rangés par box et locataire, lisibles et rangeables à la main ; coffre-fort de la société.
 */
export const emailRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
  storage: FileStorage;
}> = async (app, { prisma, mailer, storage }) => {
  /** Détail d'un email : le texte entier et ses pièces jointes. */
  async function detail(companyId: string, emailId: string) {
    const email = await findEmail(companyId, emailId);
    const extra = await prisma.emailMessage.findUniqueOrThrow({
      where: { id: emailId },
      select: {
        droppedAttachments: true,
        attachments: {
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return { ...listItem(email), bodyText: email.bodyText, ...extra };
  }

  async function findEmail(companyId: string, emailId: string) {
    const email = await prisma.emailMessage.findFirst({
      where: { id: emailId, companyId },
      select: emailSelect,
    });
    if (!email) throw notFound('Email introuvable.');
    return email;
  }

  /** Vérifie que le box et le locataire indiqués sont bien ceux de la société. */
  async function checkFiling(
    companyId: string,
    { unitId, tenantId }: { unitId?: string | null; tenantId?: string | null },
  ) {
    if (unitId) {
      const unit = await prisma.unit.count({ where: { id: unitId, site: { companyId } } });
      if (!unit) throw notFound('Box introuvable.');
    }
    if (tenantId) {
      const tenant = await prisma.tenant.count({ where: { id: tenantId, companyId } });
      if (!tenant) throw notFound('Locataire introuvable.');
    }
  }

  app.get('/companies/:companyId/emails', { config: { access: MANAGE } }, async (request) => {
    const { direction, siteId, unitId, tenantId, unfiled, q, cursor } = parse(
      emailListQuerySchema,
      request.query,
    );
    const where: Prisma.EmailMessageWhereInput = {
      companyId: request.membership.companyId,
      ...(direction ? { direction } : {}),
      ...(siteId ? { unit: { siteId } } : {}),
      ...(unitId ? { unitId } : {}),
      ...(tenantId ? { tenantId } : {}),
      ...(unfiled ? { unitId: null, tenantId: null } : {}),
      ...(q
        ? {
            OR: [
              { subject: { contains: q, mode: 'insensitive' } },
              { fromAddress: { contains: q, mode: 'insensitive' } },
              { toAddress: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const rows = await prisma.emailMessage.findMany({
      where,
      select: emailSelect,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: PAGE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const more = rows.length > PAGE;
    const items = rows.slice(0, PAGE);
    return { items: items.map(listItem), nextCursor: more ? items.at(-1)!.id : null };
  });

  app.get(
    '/companies/:companyId/emails/:emailId',
    { config: { access: MANAGE } },
    async (request) => {
      const { emailId } = request.params as { emailId: string };
      return detail(request.membership.companyId, emailId);
    },
  );

  /** Range à la main : box et locataire. Les pièces jointes suivent l'email (W18). */
  app.patch(
    '/companies/:companyId/emails/:emailId',
    { config: { access: MANAGE } },
    async (request) => {
      const { emailId } = request.params as { emailId: string };
      const { companyId } = request.membership;
      const input = parse(emailFileSchema, request.body);
      await findEmail(companyId, emailId);
      await checkFiling(companyId, input);
      await prisma.$transaction(async (tx) => {
        await tx.emailMessage.update({ where: { id: emailId }, data: input });
        await fileAttachments(tx, emailId);
      });
      return detail(companyId, emailId);
    },
  );

  /** Écrit à un locataire : l'email part au nom de la société, la réponse revient sur son adresse. */
  app.post(
    '/companies/:companyId/emails',
    { config: { access: MANAGE } },
    async (request, reply) => {
      const { companyId } = request.membership;
      const input = parse(emailSendSchema, request.body);
      const tenant = await prisma.tenant.findFirst({
        where: { id: input.tenantId, companyId },
        select: {
          id: true,
          email: true,
          leases: { where: { status: 'ACTIVE' }, select: { unitId: true } },
        },
      });
      if (!tenant) throw notFound('Locataire introuvable.');
      const replied = input.replyToId ? await findEmail(companyId, input.replyToId) : null;
      const unitId =
        input.unitId ??
        replied?.unit?.id ??
        (tenant.leases.length === 1 ? tenant.leases[0]!.unitId : null);
      await checkFiling(companyId, { unitId });
      const company = await prisma.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { name: true, inboundEmail: true },
      });
      const message = {
        ...mail(tenant.email, input.subject, input.body.split(/\n{2,}/)),
        fromName: `${company.name} via Loumybox`,
        personal: true,
        ...(company.inboundEmail ? { replyTo: company.inboundEmail } : {}),
      };
      let filed: { id: string } | null;
      try {
        filed = await sendToTenant(
          prisma,
          mailer,
          message,
          { companyId, unitId, tenantId: tenant.id },
          (error) => request.log.error({ err: error }, 'email au locataire non rangé'),
        );
      } catch (error) {
        request.log.error({ err: error }, 'email au locataire non envoyé');
        throw new AppError(
          502,
          'EMAIL_NOT_SENT',
          "L'email n'est pas parti. Réessayez dans quelques minutes.",
        );
      }
      reply.code(201);
      if (!filed) return null;
      return detail(companyId, filed.id);
    },
  );

  /** Coffre-fort : documents et emails comptés par société, site et box. */
  app.get('/companies/:companyId/vault', { config: { access: READ } }, async (request) => {
    const { companyId, role } = request.membership;
    const canReadEmails = role !== 'PARTNER';
    const visible = visibleTo(role);
    const [
      company,
      sites,
      byUnit,
      byLeaseUnit,
      bySite,
      companyDocs,
      emailsByUnit,
      emailsBySite,
      unfiled,
    ] = await Promise.all([
      prisma.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { inboundEmail: true },
      }),
      prisma.site.findMany({
        where: { companyId },
        select: {
          id: true,
          name: true,
          units: {
            select: {
              id: true,
              reference: true,
              status: true,
              leases: {
                where: { status: { in: ['ACTIVE', 'DRAFT'] } },
                select: { tenant: { select: { firstName: true, lastName: true } } },
                orderBy: { startDate: 'desc' },
                take: 1,
              },
            },
            orderBy: { reference: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.document.groupBy({
        by: ['unitId'],
        where: { companyId, unitId: { not: null }, ...visible },
        _count: { _all: true },
      }),
      // Documents d'un bail (bail signé, quittances) : comptés dans son box.
      prisma.document.findMany({
        where: { companyId, unitId: null, leaseId: { not: null }, ...visible },
        select: { lease: { select: { unitId: true } } },
      }),
      prisma.document.groupBy({
        by: ['siteId'],
        where: { companyId, siteId: { not: null }, unitId: null, leaseId: null, ...visible },
        _count: { _all: true },
      }),
      prisma.document.count({
        where: {
          companyId,
          siteId: null,
          unitId: null,
          leaseId: null,
          tenantId: null,
          applicationId: null,
          emailMessageId: null,
          ...visible,
        },
      }),
      canReadEmails
        ? prisma.emailMessage.groupBy({
            by: ['unitId'],
            where: { companyId, unitId: { not: null } },
            _count: { _all: true },
          })
        : [],
      canReadEmails
        ? prisma.emailMessage.findMany({
            where: { companyId, unitId: { not: null } },
            select: { unit: { select: { siteId: true } } },
          })
        : [],
      canReadEmails
        ? prisma.emailMessage.count({ where: { companyId, unitId: null, tenantId: null } })
        : 0,
    ]);
    const docsOf = new Map<string, number>();
    for (const g of byUnit) docsOf.set(g.unitId!, g._count._all);
    for (const d of byLeaseUnit) {
      const id = d.lease!.unitId;
      docsOf.set(id, (docsOf.get(id) ?? 0) + 1);
    }
    const emailsOf = new Map(emailsByUnit.map((g) => [g.unitId!, g._count._all]));
    const siteEmails = new Map<string, number>();
    for (const e of emailsBySite) {
      const id = e.unit!.siteId;
      siteEmails.set(id, (siteEmails.get(id) ?? 0) + 1);
    }
    const siteDocs = new Map(bySite.map((g) => [g.siteId!, g._count._all]));
    return {
      inboundEmail: company.inboundEmail,
      company: { documents: companyDocs },
      sites: sites.map((s) => ({
        id: s.id,
        name: s.name,
        documents: siteDocs.get(s.id) ?? 0,
        emails: siteEmails.get(s.id) ?? 0,
        units: s.units.map((u) => {
          const tenant = u.leases[0]?.tenant;
          return {
            id: u.id,
            reference: u.reference,
            status: u.status,
            tenantName: tenant ? `${tenant.firstName} ${tenant.lastName}` : null,
            documents: docsOf.get(u.id) ?? 0,
            emails: emailsOf.get(u.id) ?? 0,
          };
        }),
      })),
      unfiledEmails: unfiled,
    };
  });

  /**
   * Réception (service d'emails) : l'email arrivé sur l'adresse dédiée d'une société y est rangé,
   * avec le locataire de l'expéditeur et son box s'il n'en loue qu'un. Ses pièces jointes (PDF et
   * photos) sont gardées comme documents, rangées avec lui (W18). Protégé par un secret partagé ;
   * fermé en production tant qu'il n'est pas configuré.
   */
  app.post(
    '/webhooks/inbound-email',
    // Les pièces jointes arrivent en base64 : un tiers de plus que les 25 Mo de l'email.
    {
      config: { access: 'public' },
      bodyLimit: Math.ceil((INBOUND_MAX_BYTES * 4) / 3) + 1024 * 1024,
    },
    async (request, reply) => {
      const secret = config.inboundWebhookSecret;
      if (!secret) throw notFound('Route introuvable.');
      const given = request.headers['x-loumybox-secret'];
      if (!sameSecret(typeof given === 'string' ? given : undefined, secret)) {
        throw new AppError(401, 'UNAUTHORIZED', 'Secret de réception invalide.');
      }
      const input = parse(inboundEmailSchema, request.body);
      if (input.messageId) {
        const known = await prisma.emailMessage.findUnique({
          where: { externalId: input.messageId },
          select: {
            id: true,
            tenantId: true,
            unitId: true,
            droppedAttachments: true,
            _count: { select: { attachments: true } },
          },
        });
        // Déjà reçu : le service renvoie parfois le même email ; rien n'est rangé deux fois.
        if (known) {
          const { _count, ...e } = known;
          return { ...e, attachmentCount: _count.attachments };
        }
      }
      const recipients = input.to.map(bareAddress);
      const company = await prisma.company.findFirst({
        where: { inboundEmail: { in: recipients, mode: 'insensitive' } },
        select: { id: true, inboundEmail: true },
      });
      if (!company) throw notFound("Aucune société n'utilise cette adresse.");
      const from = bareAddress(input.from);
      const tenant = await prisma.tenant.findFirst({
        where: { companyId: company.id, email: { equals: from, mode: 'insensitive' } },
        select: {
          id: true,
          leases: { where: { status: { in: ['ACTIVE', 'DRAFT'] } }, select: { unitId: true } },
        },
      });
      const units = [...new Set(tenant?.leases.map((l) => l.unitId) ?? [])];
      const select = {
        id: true,
        tenantId: true,
        unitId: true,
        droppedAttachments: true,
        _count: { select: { attachments: true } },
      } as const;
      const present = ({ _count, ...e }: { _count: { attachments: number } } & object) => ({
        ...e,
        attachmentCount: _count.attachments,
      });
      const { kept, dropped } = sortAttachments(input.attachments);
      const rows = await storeAttachments(storage, kept);
      try {
        const email = await prisma.$transaction(async (tx) => {
          const created = await tx.emailMessage.create({
            data: {
              companyId: company.id,
              tenantId: tenant?.id ?? null,
              unitId: units.length === 1 ? units[0]! : null,
              direction: 'IN',
              externalId: input.messageId ?? null,
              fromAddress: from,
              toAddress: company.inboundEmail!,
              subject: input.subject.trim() || '(sans objet)',
              bodyText: input.text.trim(),
              droppedAttachments: dropped,
              attachments: {
                createMany: { data: rows.map((r) => ({ ...r, companyId: company.id })) },
              },
            },
            select: { id: true },
          });
          await fileAttachments(tx, created.id);
          return tx.emailMessage.findUniqueOrThrow({ where: { id: created.id }, select });
        });
        reply.code(202);
        return present(email);
      } catch (error) {
        await discard(storage, rows);
        // Deux livraisons simultanées du même message : la seconde renvoie la première.
        if (!input.messageId || !isUniqueViolation(error)) throw error;
        return present(
          await prisma.emailMessage.findUniqueOrThrow({
            where: { externalId: input.messageId },
            select,
          }),
        );
      }
    },
  );
};
