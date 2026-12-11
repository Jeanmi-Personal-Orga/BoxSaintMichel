import {
  visitCancelSchema,
  visitCreateSchema,
  visitProposeSchema,
  visitSettingsSchema,
  type VisitStatus,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { config } from '../config.ts';
import type { Mailer } from '../emails/mailer.ts';
import {
  visitCancelledEmail,
  visitConfirmedEmail,
  visitRequestedEmail,
  visitRequestSentEmail,
  visitRescheduledEmail,
  visitSlotAcceptedEmail,
} from '../emails/visits.ts';
import { AppError, notFound, parse } from '../errors.ts';
import { freeSlots, type VisitRules } from '../visits/slots.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;
const OPEN = ['TO_CONFIRM', 'CONFIRMED', 'RESCHEDULED'] as const;
/** Les visites passées restent 30 jours dans les listes (maquette G / 01). */
const KEPT_MS = 30 * 864e5;

const DEFAULT_SETTINGS = {
  isEnabled: false,
  requiresConfirmation: true,
  weekdays: [] as number[],
  timeRanges: [] as { start: string; end: string }[],
  durationMinutes: 20,
  minNoticeHours: 24,
  visitorInstructions: null as string | null,
};

const visitSelect = {
  id: true,
  status: true,
  startsAt: true,
  endsAt: true,
  proposedStartsAt: true,
  message: true,
  createdAt: true,
  site: {
    select: {
      id: true,
      name: true,
      address: true,
      publicSlug: true,
      companyId: true,
      company: { select: { name: true } },
    },
  },
  unit: { select: { id: true, reference: true, areaM2: true, monthlyRentCents: true } },
  visitor: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.VisitSelect;
type VisitRow = Prisma.VisitGetPayload<{ select: typeof visitSelect }>;

/** Une visite ouverte dont l'heure est passée se lit PAST, avant même la tâche planifiée. */
function present(v: VisitRow, now = new Date()) {
  const status: VisitStatus =
    (OPEN as readonly string[]).includes(v.status) && v.endsAt <= now ? 'PAST' : v.status;
  return {
    id: v.id,
    status,
    startsAt: v.startsAt,
    endsAt: v.endsAt,
    proposedStartsAt: v.proposedStartsAt,
    message: v.message,
    createdAt: v.createdAt,
    site: {
      id: v.site.id,
      name: v.site.name,
      address: v.site.address,
      publicSlug: v.site.publicSlug,
    },
    unit: v.unit && { ...v.unit, areaM2: v.unit.areaM2 === null ? null : Number(v.unit.areaM2) },
    visitor: {
      firstName: v.visitor.firstName,
      lastName: v.visitor.lastName,
      email: v.visitor.email,
    },
    companyName: v.site.company.name,
  };
}

/** Réglages renvoyés au propriétaire, sans les colonnes techniques. */
const settingsView = (s: {
  isEnabled: boolean;
  requiresConfirmation: boolean;
  weekdays: number[];
  timeRanges: Prisma.JsonValue;
  durationMinutes: number;
  minNoticeHours: number;
  visitorInstructions: string | null;
}) => ({
  isEnabled: s.isEnabled,
  requiresConfirmation: s.requiresConfirmation,
  weekdays: s.weekdays,
  timeRanges: s.timeRanges,
  durationMinutes: s.durationMinutes,
  minNoticeHours: s.minNoticeHours,
  visitorInstructions: s.visitorInstructions,
});

const rulesOf = (s: {
  weekdays: number[];
  timeRanges: Prisma.JsonValue;
  durationMinutes: number;
  minNoticeHours: number;
}): VisitRules => ({
  weekdays: s.weekdays,
  timeRanges: (s.timeRanges as { start: string; end: string }[] | null) ?? [],
  durationMinutes: s.durationMinutes,
  minNoticeHours: s.minNoticeHours,
});

/**
 * Visites (W9, parcours F et G) : réglages par site, créneaux publics, demande par un visiteur
 * connecté, confirmation, autre créneau ou annulation par le propriétaire ou le gestionnaire.
 */
export const visitRoutes: FastifyPluginAsync<{ prisma: PrismaClient; mailer: Mailer }> = async (
  app,
  { prisma, mailer },
) => {
  const send = (
    log: { error: (o: object, m: string) => void },
    message: Parameters<Mailer['send']>[0],
  ) =>
    mailer.send(message).catch((error: unknown) => log.error({ err: error }, 'email non envoyé'));

  /** Emails du propriétaire et des gestionnaires d'une société. */
  const deciders = async (companyId: string) =>
    (
      await prisma.membership.findMany({
        where: { companyId, role: { in: ['OWNER', 'MANAGER'] } },
        select: { user: { select: { email: true } } },
      })
    ).map((m) => m.user.email);

  /** Créneaux occupés d'un site : visites ouvertes et créneaux proposés. */
  async function takenSlots(siteId: string, durationMinutes: number, exceptId?: string) {
    const visits = await prisma.visit.findMany({
      where: {
        siteId,
        status: { in: [...OPEN] },
        endsAt: { gt: new Date() },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { startsAt: true, endsAt: true, proposedStartsAt: true, status: true },
    });
    return visits.flatMap((v) => [
      { startsAt: v.startsAt, endsAt: v.endsAt },
      ...(v.proposedStartsAt
        ? [
            {
              startsAt: v.proposedStartsAt,
              endsAt: new Date(v.proposedStartsAt.getTime() + durationMinutes * 60_000),
            },
          ]
        : []),
    ]);
  }

  const companyLink = (companyId: string, visitId: string) =>
    `${config.webUrl}/gestion/${companyId}/demandes?onglet=visites&visite=${visitId}`;

  // ─── Réglages du site ──────────────────────────────────────────────────────

  async function findSite(companyId: string, siteId: string) {
    const site = await prisma.site.findFirst({
      where: { id: siteId, companyId },
      select: { id: true },
    });
    if (!site) throw notFound('Site introuvable.');
  }

  app.get(
    '/companies/:companyId/sites/:siteId/visit-settings',
    { config: { access: READ } },
    async (request) => {
      const { siteId } = request.params as { siteId: string };
      await findSite(request.membership.companyId, siteId);
      const settings = await prisma.siteVisitSettings.findUnique({ where: { siteId } });
      if (!settings) return DEFAULT_SETTINGS;
      return settingsView(settings);
    },
  );

  app.put(
    '/companies/:companyId/sites/:siteId/visit-settings',
    { config: { access: WRITE } },
    async (request) => {
      const { siteId } = request.params as { siteId: string };
      await findSite(request.membership.companyId, siteId);
      const input = parse(visitSettingsSchema, request.body);
      const data = { ...input, visitorInstructions: input.visitorInstructions || null };
      const saved = await prisma.siteVisitSettings.upsert({
        where: { siteId },
        create: { siteId, ...data },
        update: data,
      });
      return settingsView(saved);
    },
  );

  // ─── Public ────────────────────────────────────────────────────────────────

  async function publicSettings(publicSlug: string) {
    const site = await prisma.site.findFirst({
      where: { publicSlug, isPublic: true },
      select: {
        id: true,
        name: true,
        address: true,
        companyId: true,
        visitSettings: true,
      },
    });
    if (!site) throw notFound('Site introuvable.');
    if (!site.visitSettings?.isEnabled) {
      throw new AppError(404, 'VISITS_DISABLED', 'Ce site ne propose pas de visites.');
    }
    return { ...site, settings: site.visitSettings };
  }

  /** Créneaux libres des 14 prochains jours ; 404 si les visites sont désactivées. */
  app.get(
    '/public/sites/:publicSlug/visit-slots',
    { config: { access: 'public' } },
    async (request) => {
      const { settings, id } = await publicSettings(
        (request.params as { publicSlug: string }).publicSlug,
      );
      const slots = freeSlots(rulesOf(settings), await takenSlots(id, settings.durationMinutes));
      return {
        durationMinutes: settings.durationMinutes,
        requiresConfirmation: settings.requiresConfirmation,
        visitorInstructions: settings.visitorInstructions,
        slots,
      };
    },
  );

  /** Demande une visite sur un créneau libre ; confirmée d'office si le site ne confirme pas. */
  app.post(
    '/public/sites/:publicSlug/visits',
    { config: { access: 'user' } },
    async (request, reply) => {
      const site = await publicSettings((request.params as { publicSlug: string }).publicSlug);
      const input = parse(visitCreateSchema, request.body);
      const startsAt = new Date(input.startsAt);
      const already = await prisma.visit.count({
        where: {
          siteId: site.id,
          visitorId: request.userId,
          status: { in: [...OPEN] },
          endsAt: { gt: new Date() },
        },
      });
      if (already > 0) {
        throw new AppError(
          409,
          'VISIT_ALREADY_PLANNED',
          'Vous avez déjà une visite prévue sur ce site. Retrouvez-la dans votre espace.',
        );
      }
      if (input.unitId) {
        const unit = await prisma.unit.count({ where: { id: input.unitId, siteId: site.id } });
        if (!unit) throw notFound('Box introuvable.');
      }
      const status = site.settings.requiresConfirmation ? 'TO_CONFIRM' : 'CONFIRMED';
      // Créneau vérifié et réservé d'un seul tenant : deux visiteurs ne prennent pas le même.
      const visit = await prisma.$transaction(
        async (tx) => {
          const taken = await tx.visit.findMany({
            where: { siteId: site.id, status: { in: [...OPEN] }, endsAt: { gt: new Date() } },
            select: { startsAt: true, endsAt: true },
          });
          const slot = freeSlots(rulesOf(site.settings), taken).find(
            (s) => s.startsAt.getTime() === startsAt.getTime(),
          );
          if (!slot) {
            throw new AppError(
              409,
              'SLOT_UNAVAILABLE',
              "Ce créneau n'est plus libre. Choisissez-en un autre.",
            );
          }
          return tx.visit.create({
            data: {
              siteId: site.id,
              unitId: input.unitId ?? null,
              visitorId: request.userId,
              startsAt: slot.startsAt,
              endsAt: slot.endsAt,
              message: input.message || null,
              status,
            },
            select: visitSelect,
          });
        },
        { isolationLevel: 'Serializable' },
      );
      const visitorName = `${visit.visitor.firstName} ${visit.visitor.lastName}`;
      await Promise.all(
        (await deciders(site.companyId)).map((to) =>
          send(
            request.log,
            visitRequestedEmail({
              to,
              startsAt: visit.startsAt,
              siteName: site.name,
              visitorName,
              toConfirm: status === 'TO_CONFIRM',
              link: companyLink(site.companyId, visit.id),
            }),
          ),
        ),
      );
      if (status === 'TO_CONFIRM') {
        await send(
          request.log,
          visitRequestSentEmail({
            to: visit.visitor.email,
            companyName: visit.site.company.name,
            startsAt: visit.startsAt,
            siteName: site.name,
            link: `${config.webUrl}/espace`,
          }),
        );
      } else {
        await send(
          request.log,
          visitConfirmedEmail({
            to: visit.visitor.email,
            companyName: visit.site.company.name,
            startsAt: visit.startsAt,
            siteName: site.name,
            address: site.address,
            instructions: site.settings.visitorInstructions,
            link: `${config.webUrl}/espace`,
          }),
        );
      }
      reply.code(201);
      return present(visit);
    },
  );

  // ─── Visiteur ──────────────────────────────────────────────────────────────

  app.get('/me/visits', { config: { access: 'user' } }, async (request) => {
    const visits = await prisma.visit.findMany({
      where: { visitorId: request.userId, endsAt: { gt: new Date(Date.now() - KEPT_MS) } },
      select: visitSelect,
      orderBy: { startsAt: 'asc' },
    });
    return { items: visits.map((v) => present(v)), nextCursor: null };
  });

  async function ownVisit(userId: string, visitId: string) {
    const visit = await prisma.visit.findFirst({
      where: { id: visitId, visitorId: userId },
      select: visitSelect,
    });
    if (!visit) throw notFound('Visite introuvable.');
    return visit;
  }

  const notOpen = () => new AppError(409, 'VISIT_NOT_OPEN', 'Cette visite est passée ou annulée.');

  /** Accepte le créneau proposé : la visite y passe, confirmée. */
  app.post('/me/visits/:visitId/accept-slot', { config: { access: 'user' } }, async (request) => {
    const visit = await ownVisit(request.userId, (request.params as { visitId: string }).visitId);
    if (
      visit.status !== 'RESCHEDULED' ||
      !visit.proposedStartsAt ||
      visit.proposedStartsAt <= new Date()
    ) {
      throw notOpen();
    }
    const duration = visit.endsAt.getTime() - visit.startsAt.getTime();
    const updated = await prisma.visit.update({
      where: { id: visit.id },
      data: {
        startsAt: visit.proposedStartsAt,
        endsAt: new Date(visit.proposedStartsAt.getTime() + duration),
        proposedStartsAt: null,
        status: 'CONFIRMED',
        reminderSentAt: null,
      },
      select: visitSelect,
    });
    const visitorName = `${visit.visitor.firstName} ${visit.visitor.lastName}`;
    await Promise.all(
      (await deciders(visit.site.companyId)).map((to) =>
        send(
          request.log,
          visitSlotAcceptedEmail({
            to,
            startsAt: updated.startsAt,
            siteName: visit.site.name,
            visitorName,
            link: companyLink(visit.site.companyId, visit.id),
          }),
        ),
      ),
    );
    return present(updated);
  });

  app.post('/me/visits/:visitId/cancel', { config: { access: 'user' } }, async (request) => {
    const visit = await ownVisit(request.userId, (request.params as { visitId: string }).visitId);
    const { message } = parse(visitCancelSchema, request.body ?? {});
    if (present(visit).status === 'PAST' || !(OPEN as readonly string[]).includes(visit.status))
      throw notOpen();
    const updated = await prisma.visit.update({
      where: { id: visit.id },
      data: { status: 'CANCELLED' },
      select: visitSelect,
    });
    const by = `${visit.visitor.firstName} ${visit.visitor.lastName}`;
    await Promise.all(
      (await deciders(visit.site.companyId)).map((to) =>
        send(
          request.log,
          visitCancelledEmail({
            to,
            startsAt: visit.startsAt,
            siteName: visit.site.name,
            by,
            message: message || null,
            linkLabel: 'Voir les visites',
            link: companyLink(visit.site.companyId, visit.id),
          }),
        ),
      ),
    );
    return present(updated);
  });

  // ─── Propriétaire ──────────────────────────────────────────────────────────

  app.get('/companies/:companyId/visits', { config: { access: READ } }, async (request) => {
    const visits = await prisma.visit.findMany({
      where: {
        site: { companyId: request.membership.companyId },
        endsAt: { gt: new Date(Date.now() - KEPT_MS) },
      },
      select: visitSelect,
      orderBy: { startsAt: 'asc' },
    });
    return { items: visits.map((v) => present(v)), nextCursor: null };
  });

  async function companyVisit(companyId: string, visitId: string) {
    const visit = await prisma.visit.findFirst({
      where: { id: visitId, site: { companyId } },
      select: visitSelect,
    });
    if (!visit) throw notFound('Visite introuvable.');
    if (present(visit).status === 'PAST' || !(OPEN as readonly string[]).includes(visit.status))
      throw notOpen();
    return visit;
  }

  app.post(
    '/companies/:companyId/visits/:visitId/confirm',
    { config: { access: WRITE } },
    async (request) => {
      const visit = await companyVisit(
        request.membership.companyId,
        (request.params as { visitId: string }).visitId,
      );
      if (visit.status !== 'TO_CONFIRM')
        throw new AppError(409, 'VISIT_NOT_OPEN', "Cette visite n'est pas à confirmer.");
      const updated = await prisma.visit.update({
        where: { id: visit.id },
        data: { status: 'CONFIRMED', decidedById: request.userId },
        select: visitSelect,
      });
      const settings = await prisma.siteVisitSettings.findUnique({
        where: { siteId: visit.site.id },
        select: { visitorInstructions: true },
      });
      await send(
        request.log,
        visitConfirmedEmail({
          to: visit.visitor.email,
          companyName: visit.site.company.name,
          startsAt: visit.startsAt,
          siteName: visit.site.name,
          address: visit.site.address,
          instructions: settings?.visitorInstructions ?? null,
          link: `${config.webUrl}/espace`,
        }),
      );
      return present(updated);
    },
  );

  /** Propose un autre créneau, libre et à venir ; le visiteur l'accepte ou annule. */
  app.post(
    '/companies/:companyId/visits/:visitId/propose-slot',
    { config: { access: WRITE } },
    async (request) => {
      const visit = await companyVisit(
        request.membership.companyId,
        (request.params as { visitId: string }).visitId,
      );
      const input = parse(visitProposeSchema, request.body);
      const startsAt = new Date(input.startsAt);
      const duration = visit.endsAt.getTime() - visit.startsAt.getTime();
      if (startsAt <= new Date()) {
        const message = 'Proposez un créneau à venir.';
        throw new AppError(400, 'VALIDATION_ERROR', message, [{ path: 'startsAt', message }]);
      }
      const end = new Date(startsAt.getTime() + duration);
      const taken = await takenSlots(visit.site.id, duration / 60_000, visit.id);
      if (taken.some((t) => t.startsAt < end && t.endsAt > startsAt)) {
        throw new AppError(409, 'SLOT_UNAVAILABLE', 'Une autre visite occupe déjà ce créneau.');
      }
      const updated = await prisma.visit.update({
        where: { id: visit.id },
        data: { status: 'RESCHEDULED', proposedStartsAt: startsAt, decidedById: request.userId },
        select: visitSelect,
      });
      await send(
        request.log,
        visitRescheduledEmail({
          to: visit.visitor.email,
          companyName: visit.site.company.name,
          startsAt,
          siteName: visit.site.name,
          message: input.message || null,
          link: `${config.webUrl}/espace`,
        }),
      );
      return present(updated);
    },
  );

  app.post(
    '/companies/:companyId/visits/:visitId/cancel',
    { config: { access: WRITE } },
    async (request) => {
      const visit = await companyVisit(
        request.membership.companyId,
        (request.params as { visitId: string }).visitId,
      );
      const { message } = parse(visitCancelSchema, request.body ?? {});
      const updated = await prisma.visit.update({
        where: { id: visit.id },
        data: { status: 'CANCELLED', decidedById: request.userId },
        select: visitSelect,
      });
      await send(
        request.log,
        visitCancelledEmail({
          to: visit.visitor.email,
          companyName: visit.site.company.name,
          startsAt: visit.startsAt,
          siteName: visit.site.name,
          by: visit.site.company.name,
          message: message || null,
          linkLabel: 'Choisir un autre créneau',
          link: `${config.webUrl}/sites/${visit.site.publicSlug}?visite=1`,
        }),
      );
      return present(updated);
    },
  );
};
