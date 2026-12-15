import {
  type CalendarKind,
  type Dashboard,
  dashboardQuerySchema,
  type DashboardEvent,
  type DashboardTodo,
} from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { parisToday } from '../dates.ts';
import {
  calendarDays,
  daysBetween,
  groupLateByLease,
  isoDay,
  parisDay,
  rentBuckets,
  sortTodo,
} from '../dashboard/build.ts';
import { parse } from '../errors.ts';
import { addMonths, toDay } from '../leases/lifecycle.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const DAY = 86_400_000;
const UPCOMING_VISITS = ['TO_CONFIRM', 'CONFIRMED', 'RESCHEDULED'] as const;

const person = { select: { id: true, firstName: true, lastName: true } } as const;
const unitRef = {
  select: { id: true, reference: true, site: { select: { name: true, companyId: true } } },
} as const;
const siteRef = { select: { name: true, companyId: true } } as const;

/**
 * Tableau de bord d'une société (maquette « Web / D / 01 ») : box, loyers du mois en cours,
 * choses à traiter, sept prochains jours et calendrier du mois demandé. `GET /me/dashboard`
 * (W21) fait de même sur toutes les sociétés de l'utilisateur, avec les loyers de chacune.
 */
export const dashboardRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  app.get('/companies/:companyId/dashboard', { config: { access: READ } }, async (request) => {
    const query = parse(dashboardQuerySchema, request.query);
    return buildDashboard(prisma, [request.membership.companyId], query.month);
  });

  /** « Toutes les sociétés » : chaque société dont l'utilisateur est membre (tous rôles lisent). */
  app.get('/me/dashboard', { config: { access: 'user' } }, async (request) => {
    const query = parse(dashboardQuerySchema, request.query);
    const memberships = await prisma.membership.findMany({
      where: { userId: request.userId },
      select: { company: { select: { id: true, name: true } } },
      orderBy: { company: { name: 'asc' } },
    });
    const companies = memberships.map((m) => m.company);
    return buildDashboard(
      prisma,
      companies.map((c) => c.id),
      query.month,
      companies,
    );
  });
};

/** Tableau de bord des sociétés `ids` ; avec `companies`, les loyers du mois de chacune en plus. */
async function buildDashboard(
  prisma: PrismaClient,
  ids: string[],
  month: string | undefined,
  companies?: { id: string; name: string }[],
): Promise<Dashboard> {
  {
    const companyId = { in: ids };
    const today = parisToday();
    const rentMonth = isoDay(today).slice(0, 7);
    const monthStart = toDay(`${rentMonth}-01`);
    const calendarMonth = month ?? rentMonth;
    const calStart = toDay(`${calendarMonth}-01`);
    const calEnd = addMonths(calStart, 1);
    const weekEnd = new Date(today.getTime() + 7 * DAY);
    // Visites : instants ; on prend un jour de marge de chaque côté, puis on filtre en jour de Paris.
    const visitFrom = new Date(Math.min(calStart.getTime(), today.getTime()) - DAY);
    const visitTo = new Date(Math.max(calEnd.getTime(), weekEnd.getTime()) + DAY);

    const ofCompany = { lease: { unit: { site: { companyId } } } };
    const [
      units,
      sites,
      freeUnits,
      rentRows,
      latePayments,
      applications,
      visits,
      dueRows,
      reminders,
      leaseEnds,
      visitsToConfirm,
    ] = await Promise.all([
      prisma.unit.groupBy({ by: ['status'], where: { site: { companyId } }, _count: true }),
      prisma.site.findMany({
        where: { companyId },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.unit.groupBy({
        by: ['siteId'],
        where: { site: { companyId }, status: 'FREE' },
        _count: true,
      }),
      prisma.payment.findMany({
        where: {
          ...ofCompany,
          kind: 'RENT',
          dueDate: { gte: monthStart, lt: addMonths(monthStart, 1) },
        },
        select: {
          status: true,
          dueDate: true,
          amountDueCents: true,
          amountPaidCents: true,
          lease: { select: { unit: { select: { site: { select: { companyId: true } } } } } },
        },
      }),
      prisma.payment.findMany({
        where: { ...ofCompany, status: 'LATE' },
        select: {
          id: true,
          leaseId: true,
          dueDate: true,
          amountDueCents: true,
          amountPaidCents: true,
          lease: {
            select: {
              unit: unitRef,
              tenant: {
                select: { id: true, firstName: true, lastName: true, paymentPreference: true },
              },
            },
          },
          reminders: { select: { sentAt: true }, orderBy: { sentAt: 'desc' }, take: 1 },
        },
        orderBy: { dueDate: 'asc' },
        take: 50,
      }),
      prisma.application.findMany({
        where: { unit: { site: { companyId } }, status: 'PENDING' },
        select: {
          id: true,
          createdAt: true,
          tenant: person,
          unit: {
            select: {
              id: true,
              reference: true,
              areaM2: true,
              monthlyRentCents: true,
              site: siteRef,
            },
          },
          _count: { select: { documents: { where: { reviewStatus: 'PENDING' } } } },
        },
        orderBy: { createdAt: 'asc' },
        take: 50,
      }),
      prisma.visit.findMany({
        where: {
          site: { companyId },
          status: { in: [...UPCOMING_VISITS] },
          startsAt: { gte: visitFrom, lt: visitTo },
        },
        select: {
          id: true,
          startsAt: true,
          status: true,
          visitor: { select: { firstName: true, lastName: true } },
          unit: { select: { id: true, reference: true } },
          site: siteRef,
        },
        orderBy: { startsAt: 'asc' },
      }),
      // Échéances du calendrier (toutes) et des sept prochains jours (non soldées).
      prisma.payment.findMany({
        where: {
          ...ofCompany,
          dueDate: {
            gte: new Date(Math.min(calStart.getTime(), today.getTime())),
            lt: new Date(Math.max(calEnd.getTime(), weekEnd.getTime() + DAY)),
          },
        },
        select: { status: true, dueDate: true, amountDueCents: true, amountPaidCents: true },
      }),
      prisma.reminder.findMany({
        where: {
          payment: ofCompany,
          sentAt: { gte: new Date(calStart.getTime() - DAY), lt: new Date(calEnd.getTime() + DAY) },
        },
        select: { sentAt: true },
      }),
      prisma.lease.findMany({
        where: {
          unit: { site: { companyId } },
          status: 'ACTIVE',
          endDate: {
            gte: new Date(Math.min(calStart.getTime(), today.getTime())),
            lt: new Date(Math.max(calEnd.getTime(), weekEnd.getTime() + DAY)),
          },
        },
        select: {
          id: true,
          endDate: true,
          tenant: person,
          unit: { select: { id: true, reference: true, site: { select: { companyId: true } } } },
        },
      }),
      // Visites à confirmer, sans limite de date : elles restent à traiter jusqu'à leur jour.
      prisma.visit.findMany({
        where: { site: { companyId }, status: 'TO_CONFIRM', startsAt: { gte: new Date() } },
        select: {
          id: true,
          startsAt: true,
          visitor: { select: { firstName: true, lastName: true } },
          unit: { select: { id: true, reference: true } },
          site: siteRef,
        },
        orderBy: { startsAt: 'asc' },
        take: 50,
      }),
    ]);

    const count = (status: 'FREE' | 'PENDING' | 'OCCUPIED') =>
      units.find((u) => u.status === status)?._count ?? 0;
    const free = new Map(freeUnits.map((f) => [f.siteId, f._count]));

    const todo: DashboardTodo[] = [
      ...groupLateByLease(
        latePayments.map((p) => ({
          kind: 'LATE_PAYMENT' as const,
          leaseId: p.leaseId,
          id: p.id,
          companyId: p.lease.unit.site.companyId,
          tenant: {
            id: p.lease.tenant.id,
            firstName: p.lease.tenant.firstName,
            lastName: p.lease.tenant.lastName,
          },
          unit: { id: p.lease.unit.id, reference: p.lease.unit.reference },
          siteName: p.lease.unit.site.name,
          remainingCents: p.amountDueCents - p.amountPaidCents,
          dueDate: p.dueDate.toISOString(),
          daysLate: daysBetween(p.dueDate, today),
          method: p.lease.tenant.paymentPreference,
          lastReminderAt: p.reminders[0]?.sentAt.toISOString() ?? null,
        })),
      ),
      ...visitsToConfirm.map((v) => ({
        kind: 'VISIT' as const,
        id: v.id,
        companyId: v.site.companyId,
        visitor: v.visitor,
        unit: v.unit,
        siteName: v.site.name,
        startsAt: v.startsAt.toISOString(),
      })),
      ...applications.map((a) => ({
        kind: 'APPLICATION' as const,
        id: a.id,
        companyId: a.unit.site.companyId,
        tenant: a.tenant,
        unit: {
          id: a.unit.id,
          reference: a.unit.reference,
          areaM2: a.unit.areaM2 === null ? null : Number(a.unit.areaM2),
          monthlyRentCents: a.unit.monthlyRentCents,
        },
        siteName: a.unit.site.name,
        createdAt: a.createdAt.toISOString(),
        documentsToReview: a._count.documents,
      })),
    ];

    // Sept prochains jours : aujourd'hui compris, jusqu'à J+7.
    const todayIso = isoDay(today);
    const lastIso = isoDay(weekEnd);
    const inWeek = (d: string) => d >= todayIso && d <= lastIso;
    const dueByDay = new Map<string, { count: number; remainingCents: number }>();
    for (const p of dueRows) {
      const d = isoDay(p.dueDate);
      if (!inWeek(d) || (p.status !== 'PENDING' && p.status !== 'PARTIAL')) continue;
      const entry = dueByDay.get(d) ?? { count: 0, remainingCents: 0 };
      entry.count += 1;
      entry.remainingCents += p.amountDueCents - p.amountPaidCents;
      dueByDay.set(d, entry);
    }
    const next7Days: DashboardEvent[] = [
      ...visits
        .filter((v) => inWeek(parisDay(v.startsAt)) && v.startsAt.getTime() >= Date.now())
        .map((v) => ({
          kind: 'VISIT' as const,
          id: v.id,
          companyId: v.site.companyId,
          date: parisDay(v.startsAt),
          startsAt: v.startsAt.toISOString(),
          visitor: v.visitor,
          unit: v.unit,
          siteName: v.site.name,
          status: v.status as (typeof UPCOMING_VISITS)[number],
        })),
      ...[...dueByDay].map(([date, e]) => ({ kind: 'DUE' as const, date, ...e })),
      ...leaseEnds
        .filter((l) => inWeek(isoDay(l.endDate!)))
        .map((l) => ({
          kind: 'LEASE_END' as const,
          id: l.id,
          companyId: l.unit.site.companyId,
          date: isoDay(l.endDate!),
          tenant: l.tenant,
          unit: { id: l.unit.id, reference: l.unit.reference },
        })),
    ].sort((a, b) => a.date.localeCompare(b.date) || eventTime(a) - eventTime(b));

    const inCalendar = (d: string) => d.startsWith(calendarMonth);
    const marks: { date: string; kind: CalendarKind }[] = [
      ...dueRows.map((p) => ({ date: isoDay(p.dueDate), kind: 'DUE' as const })),
      ...visits.map((v) => ({ date: parisDay(v.startsAt), kind: 'VISIT' as const })),
      ...reminders.map((r) => ({ date: parisDay(r.sentAt), kind: 'REMINDER' as const })),
      ...leaseEnds.map((l) => ({ date: isoDay(l.endDate!), kind: 'LEASE_END' as const })),
    ].filter((m) => inCalendar(m.date));

    const dashboard: Dashboard = {
      today: todayIso,
      rentMonth,
      units: {
        total: count('FREE') + count('PENDING') + count('OCCUPIED'),
        OCCUPIED: count('OCCUPIED'),
        PENDING: count('PENDING'),
        FREE: count('FREE'),
        sites: sites.length,
        freeBySite: sites
          .map((s) => ({ siteId: s.id, name: s.name, free: free.get(s.id) ?? 0 }))
          .filter((s) => s.free > 0),
      },
      rents: rentBuckets(rentRows, today),
      ...(companies
        ? {
            companies: companies.map((c) => ({
              id: c.id,
              name: c.name,
              rents: rentBuckets(
                rentRows.filter((r) => r.lease.unit.site.companyId === c.id),
                today,
              ),
            })),
          }
        : {}),
      todo: sortTodo(todo),
      next7Days,
      calendar: { month: calendarMonth, days: calendarDays(marks) },
    };
    return dashboard;
  }
}

/** Ordre d'une journée : les échéances, puis les visites à leur heure, puis les fins de bail. */
const eventTime = (e: DashboardEvent) =>
  e.kind === 'DUE' ? 0 : e.kind === 'VISIT' ? Date.parse(e.startsAt) : Number.MAX_SAFE_INTEGER;
