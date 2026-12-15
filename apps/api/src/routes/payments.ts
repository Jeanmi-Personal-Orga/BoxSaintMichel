import {
  paymentConfirmSchema,
  paymentListQuerySchema,
  PAYMENT_STATUSES,
  type PaymentListQuery,
  type PaymentTotals,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { parisToday } from '../dates.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { deleteDocuments } from '../files/documents.ts';
import type { FileStorage } from '../files/storage.ts';
import type { Mailer } from '../emails/mailer.ts';
import { receiptEmail } from '../emails/receipts.ts';
import { sendAccessCodeIfDue } from '../leases/access-code.ts';
import { exportFilename, toCsv } from '../payments/export.ts';
import { companyCode, issueReceipt } from '../payments/receipt.ts';
import { addMonths, toDay } from '../leases/lifecycle.ts';
import {
  daysLate,
  MANUAL_LEVEL,
  reminderLevel,
  reminderSelect,
  sendReminder,
} from '../payments/reminders.ts';
import { addPayment, paymentStatus } from '../payments/status.ts';
import { sendToTenant } from '../emails/store.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

type PaymentParams = { companyId: string; paymentId: string };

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
  receiptNumber: true,
  receiptDocumentId: true,
  lease: {
    select: {
      id: true,
      paymentReference: true,
      unit: {
        select: { id: true, reference: true, site: { select: { id: true, name: true } } },
      },
      tenant: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          paymentPreference: true,
        },
      },
    },
  },
  reminders: { select: { sentAt: true }, orderBy: { sentAt: 'desc' }, take: 1 },
} satisfies Prisma.PaymentSelect;

/** Dernière relance envoyée (automatique ou manuelle), pour la ligne du suivi. */
const withLastReminder = <P extends { reminders: { sentAt: Date }[] }>({
  reminders,
  ...payment
}: P) => ({ ...payment, lastReminderAt: reminders[0]?.sentAt ?? null });

/** Montant en euros pour les messages : « 42,50 € ». */
const euros = (cents: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);

/** Refuse une échéance déjà soldée, ou un montant plus grand que le reste dû. */
function checkAmount(payment: { amountDueCents: number; amountPaidCents: number }, amount: number) {
  const remaining = payment.amountDueCents - payment.amountPaidCents;
  if (remaining <= 0) {
    throw new AppError(409, 'PAYMENT_ALREADY_PAID', 'Cette échéance est déjà payée.');
  }
  if (amount > remaining) {
    throw new AppError(
      400,
      'PAYMENT_TOO_LARGE',
      `Le montant dépasse le reste dû (${euros(remaining)}). Répartissez le paiement sur plusieurs échéances.`,
      [{ path: 'amountCents', message: `Au plus ${euros(remaining)}.` }],
    );
  }
}

const changed = () =>
  new AppError(
    409,
    'PAYMENT_CHANGED',
    'Cette échéance vient d’être modifiée par quelqu’un d’autre. Rechargez la page.',
  );

/** Filtre commun au suivi et à l'export : mois de l'échéance, statut, site, locataire, bail. */
function paymentFilter(
  companyId: string | { in: string[] },
  query: PaymentListQuery,
): Prisma.PaymentWhereInput {
  return {
    lease: {
      unit: { site: { companyId, ...(query.siteId ? { id: query.siteId } : {}) } },
      ...(query.tenantId ? { tenantId: query.tenantId } : {}),
      ...(query.leaseId ? { id: query.leaseId } : {}),
    },
    ...(query.status ? { status: query.status } : {}),
    ...(query.month
      ? {
          dueDate: {
            gte: toDay(`${query.month}-01`),
            lt: addMonths(toDay(`${query.month}-01`), 1),
          },
        }
      : {}),
  };
}

export const paymentRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  storage: FileStorage;
  mailer: Mailer;
}> = async (app, { prisma, storage, mailer }) => {
  const ofCompany = (companyId: string): Prisma.PaymentWhereInput => ({
    lease: { unit: { site: { companyId } } },
  });

  async function findPayment(companyId: string, paymentId: string) {
    const payment = await prisma.payment.findFirst({
      where: { id: paymentId, ...ofCompany(companyId) },
      select: {
        ...paymentSelect,
        confirmedById: true,
        reminders: {
          select: { id: true, level: true, channel: true, sentAt: true },
          orderBy: { sentAt: 'asc' },
        },
      },
    });
    if (!payment) throw notFound('Échéance introuvable.');
    return payment;
  }

  async function detail(companyId: string, paymentId: string) {
    const { confirmedById, ...payment } = await findPayment(companyId, paymentId);
    const confirmedBy = confirmedById
      ? await prisma.user.findUnique({
          where: { id: confirmedById },
          select: { firstName: true, lastName: true },
        })
      : null;
    const lastReminderAt = payment.reminders.at(-1)?.sentAt ?? null;
    return { ...payment, lastReminderAt, confirmedBy };
  }

  const audit = (
    tx: Prisma.TransactionClient,
    userId: string,
    companyId: string,
    action: string,
    paymentId: string,
  ) =>
    tx.auditLog.create({
      data: { userId, companyId, action, entityType: 'Payment', entityId: paymentId },
    });

  /**
   * Échéances du filtre, par date d'échéance, et totaux de tout le filtre. Avec `companies`
   * (vue « Toutes les sociétés », W21), chaque ligne porte sa société.
   */
  async function listPayments(
    where: Prisma.PaymentWhereInput,
    query: ReturnType<typeof paymentListQuerySchema.parse>,
    companies?: Map<string, string>,
  ) {
    const [rows, groups] = await Promise.all([
      prisma.payment.findMany({
        where,
        select: {
          ...paymentSelect,
          lease: {
            select: {
              ...paymentSelect.lease.select,
              unit: {
                select: {
                  id: true,
                  reference: true,
                  site: { select: { id: true, name: true, companyId: true } },
                },
              },
            },
          },
        },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        take: query.limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      }),
      prisma.payment.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
        _sum: { amountDueCents: true, amountPaidCents: true },
      }),
    ]);

    const totals: PaymentTotals = {
      count: 0,
      dueCents: 0,
      paidCents: 0,
      remainingCents: 0,
      lateCents: 0,
      byStatus: Object.fromEntries(
        PAYMENT_STATUSES.map((s) => [s, 0]),
      ) as PaymentTotals['byStatus'],
    };
    for (const group of groups) {
      const due = group._sum.amountDueCents ?? 0;
      const paid = group._sum.amountPaidCents ?? 0;
      totals.count += group._count._all;
      totals.dueCents += due;
      totals.paidCents += paid;
      totals.byStatus[group.status] = group._count._all;
      if (group.status !== 'PAID') totals.remainingCents += due - paid;
      if (group.status === 'LATE') totals.lateCents += due - paid;
    }

    const more = rows.length > query.limit;
    const items = (more ? rows.slice(0, query.limit) : rows).map((row) => {
      const { companyId, ...site } = row.lease.unit.site;
      const item = withLastReminder({
        ...row,
        lease: { ...row.lease, unit: { ...row.lease.unit, site } },
      });
      return companies
        ? { ...item, company: { id: companyId, name: companies.get(companyId)! } }
        : item;
    });
    return { totals, items, nextCursor: more ? items.at(-1)!.id : null };
  }

  /**
   * Suivi des paiements : échéances filtrées (mois de l'échéance, statut, site, locataire,
   * bail), par date d'échéance. Les totaux portent sur tout le filtre, pas sur la page.
   */
  app.get('/companies/:companyId/payments', { config: { access: READ } }, async (request) => {
    const query = parse(paymentListQuerySchema, request.query);
    return listPayments(paymentFilter(request.membership.companyId, query), query);
  });

  /** « Toutes les sociétés » (W21) : le suivi sur chaque société de l'utilisateur. */
  app.get('/me/payments', { config: { access: 'user' } }, async (request) => {
    const query = parse(paymentListQuerySchema, request.query);
    const memberships = await prisma.membership.findMany({
      where: { userId: request.userId },
      select: { company: { select: { id: true, name: true } } },
    });
    const companies = new Map(memberships.map((m) => [m.company.id, m.company.name]));
    return listPayments(paymentFilter({ in: [...companies.keys()] }, query), query, companies);
  });

  /**
   * Export comptable en CSV, mêmes filtres que le suivi (sans pagination) : une ligne par
   * échéance, par date d'échéance puis box.
   */
  app.get(
    '/companies/:companyId/payments/export',
    { config: { access: READ } },
    async (request, reply) => {
      const query = parse(paymentListQuerySchema, request.query);
      const { companyId } = request.membership;
      const [company, rows] = await Promise.all([
        prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } }),
        prisma.payment.findMany({
          where: paymentFilter(companyId, query),
          select: {
            kind: true,
            period: true,
            amountDueCents: true,
            amountPaidCents: true,
            paidAt: true,
            method: true,
            status: true,
            receiptNumber: true,
            lease: {
              select: {
                unit: { select: { reference: true, site: { select: { name: true } } } },
                tenant: { select: { firstName: true, lastName: true } },
              },
            },
          },
          orderBy: [{ dueDate: 'asc' }, { lease: { unit: { reference: 'asc' } } }, { id: 'asc' }],
        }),
      ]);
      const csv = toCsv(
        rows.map(({ lease, ...p }) => ({
          ...p,
          companyName: company.name,
          siteName: lease.unit.site.name,
          unitReference: lease.unit.reference,
          tenantName: `${lease.tenant.firstName} ${lease.tenant.lastName}`,
        })),
      );
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="${exportFilename(companyCode(company.name), query.month)}"`,
        )
        .header('cache-control', 'no-store')
        .send(csv);
    },
  );

  app.get(
    '/companies/:companyId/payments/:paymentId',
    { config: { access: READ } },
    async (request) => {
      const { paymentId } = request.params as PaymentParams;
      return detail(request.membership.companyId, paymentId);
    },
  );

  /**
   * Paiement reçu (chèque, espèces, virement), ajouté à ce qui a déjà été versé : l'échéance
   * passe en PAID si elle est soldée, sinon en PARTIAL (ou reste LATE si elle est dépassée).
   * Un montant plus grand que le reste dû est refusé : on le répartit sur plusieurs échéances.
   * Deux saisies simultanées ne dépassent jamais le montant dû : la base refuse celle qui ne
   * tient plus dans le reste (addPayment).
   */
  app.post(
    '/companies/:companyId/payments/:paymentId/confirm',
    { config: { access: WRITE } },
    async (request) => {
      const { paymentId } = request.params as PaymentParams;
      const { companyId } = request.membership;
      const input = parse(paymentConfirmSchema, request.body);
      const payment = await findPayment(companyId, paymentId);

      const today = parisToday();
      const paidAt = toDay(input.paidAt);
      if (paidAt > today) {
        throw new AppError(400, 'VALIDATION_ERROR', 'La date du paiement est à venir.', [
          { path: 'paidAt', message: 'Indiquez une date passée ou celle du jour.' },
        ]);
      }
      checkAmount(payment, input.amountCents);

      await prisma.$transaction(async (tx) => {
        const added = await addPayment(
          tx,
          payment,
          {
            amountCents: input.amountCents,
            paidAt,
            method: input.method,
            confirmedById: request.userId,
          },
          today,
        );
        if (!added) {
          // Une autre saisie est passée entre-temps : même message qu'avant, d'après l'état actuel.
          checkAmount(await findPayment(companyId, paymentId), input.amountCents);
          throw changed();
        }
        await audit(tx, request.userId, companyId, 'PAYMENT_CONFIRMED', paymentId);
      });
      // Le paiement est enregistré : un échec du document ou de l'email ne l'annule pas. Le
      // document manquant est émis au premier téléchargement.
      try {
        const receipt = await issueReceipt(prisma, storage, paymentId);
        if (receipt) {
          await sendToTenant(
            prisma,
            mailer,
            receiptEmail({ to: receipt.tenantEmail, data: receipt.data, pdf: receipt.pdf }),
            { companyId: receipt.companyId, leaseId: receipt.leaseId },
            (error) => request.log.error({ err: error, paymentId }, 'quittance non rangée'),
          );
        }
      } catch (error) {
        request.log.error({ err: error, paymentId }, 'quittance ou reçu non émis');
      }
      // Premier paiement reçu : le code d'accès part, une seule fois (W14).
      const log = (error: unknown) =>
        request.log.error({ err: error, paymentId }, "code d'accès non envoyé");
      await sendAccessCodeIfDue(prisma, mailer, payment.lease.id, { onFilingError: log }).catch(
        log,
      );
      return detail(companyId, paymentId);
    },
  );

  /**
   * Annule une saisie faite par erreur (propriétaire seulement, tracé) : tout ce qui a été
   * saisi sur l'échéance est retiré, avec sa quittance ou son reçu. Elle redevient à recevoir,
   * ou en retard si sa date est passée.
   */
  app.post(
    '/companies/:companyId/payments/:paymentId/cancel-confirmation',
    { config: { access: ['OWNER'] } },
    async (request) => {
      const { paymentId } = request.params as PaymentParams;
      const { companyId } = request.membership;
      const payment = await findPayment(companyId, paymentId);
      const { receiptDocument: receipt } = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: { receiptDocument: { select: { id: true, fileKey: true } } },
      });
      if (payment.amountPaidCents === 0) {
        throw new AppError(
          409,
          'PAYMENT_NOT_CONFIRMED',
          'Aucun paiement n’a été saisi sur cette échéance.',
        );
      }

      await prisma.$transaction(async (tx) => {
        const { count } = await tx.payment.updateMany({
          where: { id: paymentId, amountPaidCents: payment.amountPaidCents },
          data: {
            amountPaidCents: 0,
            paidAt: null,
            method: null,
            confirmedById: null,
            receiptDocumentId: null,
            status: paymentStatus({ ...payment, amountPaidCents: 0 }, parisToday()),
          },
        });
        if (count === 0) throw changed();
        await audit(tx, request.userId, companyId, 'PAYMENT_CONFIRMATION_CANCELLED', paymentId);
      });
      if (receipt) await deleteDocuments(prisma, storage, [receipt]);
      return detail(companyId, paymentId);
    },
  );

  /**
   * Quittance ou reçu de l'échéance, en PDF. Émis à la saisie ; s'il manque (échec d'envoi,
   * paiement saisi avant P3), il est émis ici, sans email.
   */
  app.get(
    '/companies/:companyId/payments/:paymentId/receipt',
    { config: { access: READ } },
    async (request, reply) => {
      const { paymentId } = request.params as PaymentParams;
      const payment = await findPayment(request.membership.companyId, paymentId);
      if (payment.amountPaidCents === 0) {
        throw notFound('Aucun paiement saisi sur cette échéance : pas encore de quittance.');
      }
      const { receiptDocument } = await prisma.payment.findUniqueOrThrow({
        where: { id: paymentId },
        select: { receiptDocument: { select: { fileKey: true } } },
      });
      const pdf = receiptDocument
        ? await storage.get(receiptDocument.fileKey)
        : (await issueReceipt(prisma, storage, paymentId))?.pdf;
      if (!pdf) throw notFound('Aucun paiement saisi sur cette échéance.');
      const updated = await findPayment(request.membership.companyId, paymentId);
      const name = `${updated.receiptNumber ?? 'recu'}-${updated.lease.unit.reference}.pdf`;
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `attachment; filename="${name}"`)
        .header('cache-control', 'private, no-store')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; sandbox")
        .send(pdf);
    },
  );

  /**
   * Relance manuelle d'une échéance en retard, au texte du retard atteint (niveau 1 avant
   * 15 jours). Enregistrée au niveau 0 : elle ne remplace pas les relances automatiques. Une seule
   * par 24 heures, pour ne pas harceler le locataire.
   */
  app.post(
    '/companies/:companyId/payments/:paymentId/remind',
    { config: { access: WRITE } },
    async (request) => {
      const { paymentId } = request.params as PaymentParams;
      const { companyId } = request.membership;
      const payment = await prisma.payment.findFirst({
        where: { id: paymentId, ...ofCompany(companyId) },
        select: { ...reminderSelect, status: true },
      });
      if (!payment) throw notFound('Échéance introuvable.');
      if (payment.status !== 'LATE') {
        throw new AppError(
          409,
          'PAYMENT_NOT_LATE',
          'Cette échéance n’est pas en retard : rien à relancer.',
        );
      }
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      if (payment.reminders.some((r) => r.sentAt.getTime() > dayAgo)) {
        throw new AppError(
          409,
          'REMINDER_TOO_SOON',
          'Une relance est déjà partie pour cette échéance dans les dernières 24 heures.',
        );
      }
      const textLevel = Math.max(1, reminderLevel(daysLate(payment.dueDate, parisToday()))) as
        1 | 2 | 3;
      try {
        await sendReminder(prisma, mailer, payment, MANUAL_LEVEL, textLevel);
      } catch (error) {
        request.log.error({ err: error, paymentId }, 'relance manuelle non envoyée');
        throw new AppError(
          502,
          'EMAIL_NOT_SENT',
          'La relance n’a pas pu partir. Réessayez dans quelques minutes.',
        );
      }
      await prisma.auditLog.create({
        data: {
          userId: request.userId,
          companyId,
          action: 'PAYMENT_REMINDED',
          entityType: 'Payment',
          entityId: paymentId,
        },
      });
      return detail(companyId, paymentId);
    },
  );
};
