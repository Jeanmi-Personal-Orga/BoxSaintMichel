import type { Dashboard } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { addMonths, toDay } from '../leases/lifecycle.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('dashboard');
const app = buildApp({ prisma, mailer: createMemoryMailer() });
const DAY = 86_400_000;

type Who = 'OWNER' | 'PARTNER' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteA = '';
let lateId = '';
let olderLateId = '';
let otherLateId = '';
let applicationId = '';
let visitSoonId = '';
let visitLaterId = '';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const today = parisToday();
const monthStart = toDay(`${iso(today).slice(0, 7)}-01`);
const lastOfMonth = new Date(addMonths(monthStart, 1).getTime() - DAY);
/** Le dernier jour du mois, aucune échéance n'est « à venir » dans le mois. */
const hasUpcoming = today < lastOfMonth;
const plusDays = (n: number) => new Date(today.getTime() + n * DAY);

const get = (who: Who, query = '') =>
  app.inject({
    method: 'GET',
    url: `/companies/${companyId}/dashboard${query}`,
    headers: { authorization: `Bearer ${tokens[who]}` },
  });

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const [a, b] = await Promise.all(
    ['Moulin', 'Saint-Michel'].map((name) =>
      prisma.site.create({
        data: { companyId, name, address: 'x', publicSlug: `dash-${name}-${run}`.toLowerCase() },
      }),
    ),
  );
  siteA = a!.id;
  const unit = (siteId: string, reference: string, status: 'FREE' | 'OCCUPIED' | 'PENDING') =>
    prisma.unit.create({
      data: { siteId, reference, monthlyRentCents: 8500, depositCents: 8500, status, areaM2: 5 },
    });
  const [a1, a2] = await Promise.all([
    unit(siteA, 'A1', 'OCCUPIED'),
    unit(siteA, 'A2', 'OCCUPIED'),
  ]);
  await Promise.all([
    unit(siteA, 'A3', 'FREE'),
    unit(b!.id, 'B1', 'FREE'),
    unit(b!.id, 'B2', 'FREE'),
    unit(b!.id, 'B3', 'PENDING'),
  ]);

  const tenant = (lastName: string) =>
    prisma.tenant.create({
      data: { companyId, firstName: 'Loc', lastName, email: `${lastName}-${run}@example.test` },
    });
  const [t1, t2, t3] = await Promise.all([tenant('Leroy'), tenant('Bernard'), tenant('Moreau')]);
  const lease = (unitId: string, tenantId: string, ref: string, endDate?: Date) =>
    prisma.lease.create({
      data: {
        unitId,
        tenantId,
        startDate: addMonths(monthStart, -3),
        endDate,
        monthlyRentCents: 8500,
        depositCents: 8500,
        paymentDay: 5,
        paymentReference: `DASH-${ref}-${run}`,
        status: 'ACTIVE',
      },
    });
  const l1 = await lease(a1.id, t1!.id, 'A1');
  const l2 = await lease(a2.id, t2!.id, 'A2', plusDays(3));
  let n = 0;
  const pay = (
    leaseId: string,
    dueDate: Date,
    status: 'PENDING' | 'PARTIAL' | 'PAID' | 'LATE',
    paid = 0,
    kind: 'RENT' | 'DEPOSIT' = 'RENT',
  ) =>
    prisma.payment.create({
      data: {
        leaseId,
        kind,
        // Période unique par échéance (contrainte bail + type + période).
        period: kind === 'RENT' ? addMonths(monthStart, 24 + ++n) : null,
        dueDate,
        amountDueCents: 8500,
        amountPaidCents: paid,
        status,
      },
    });
  await pay(l2.id, monthStart, 'PAID', 8500);
  const late = await pay(l1.id, monthStart, 'LATE', 1000);
  lateId = late.id;
  await prisma.reminder.create({ data: { paymentId: late.id, level: 1, sentAt: today } });
  await pay(l1.id, today, 'PENDING'); // en attente
  if (hasUpcoming) await pay(l2.id, lastOfMonth, 'PENDING'); // à venir
  await pay(l2.id, monthStart, 'PAID', 8500, 'DEPOSIT'); // dépôt : hors loyers
  // Loyer d'un autre mois, en retard : à traiter, mais hors loyers du mois.
  otherLateId = (await pay(l2.id, addMonths(monthStart, -1), 'LATE')).id;
  // Second retard sur le bail de Leroy, plus ancien : une seule ligne pour ce bail.
  olderLateId = (await pay(l1.id, addMonths(monthStart, -2), 'LATE')).id;

  applicationId = (
    await prisma.application.create({
      data: { unitId: (await unit(b!.id, 'B4', 'FREE')).id, tenantId: t3!.id, mode: 'REQUEST' },
    })
  ).id;
  const visitor = await createUser(prisma, `visiteur-${run}@example.test`);
  const visit = (startsAt: Date, status: 'TO_CONFIRM' | 'CONFIRMED' | 'CANCELLED') =>
    prisma.visit.create({
      data: {
        siteId: siteA,
        visitorId: visitor.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
        status,
      },
    });
  visitSoonId = (await visit(new Date(plusDays(2).getTime() + 9 * 3600_000), 'TO_CONFIRM')).id;
  visitLaterId = (await visit(new Date(plusDays(40).getTime() + 9 * 3600_000), 'TO_CONFIRM')).id;
  await visit(new Date(plusDays(4).getTime() + 14 * 3600_000), 'CONFIRMED');
  await visit(new Date(plusDays(5).getTime() + 14 * 3600_000), 'CANCELLED');

  await app.ready();
  for (const who of ['OWNER', 'PARTNER', 'OUTSIDER'] as const) {
    tokens[who] = app.jwt.sign({ sub: users[who].id }, { expiresIn: 600 });
  }
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('tableau de bord', () => {
  it('box par statut et box libres par site', async () => {
    const res = await get('PARTNER');
    expect(res.statusCode, res.body).toBe(200);
    const { units, today: day } = res.json<Dashboard>();
    expect(day).toBe(iso(today));
    expect(units).toMatchObject({ total: 7, OCCUPIED: 2, PENDING: 1, FREE: 4, sites: 2 });
    expect(units.freeBySite).toEqual([
      { siteId: siteA, name: 'Moulin', free: 1 },
      expect.objectContaining({ name: 'Saint-Michel', free: 3 }),
    ]);
  });

  it('loyers du mois en cours : dépôts et autres mois exclus', async () => {
    const { rents, rentMonth } = (await get('OWNER')).json<Dashboard>();
    expect(rentMonth).toBe(iso(today).slice(0, 7));
    expect(rents.paid).toEqual({ count: 1, cents: 8500 });
    expect(rents.late).toEqual({ count: 1, cents: 7500 });
    expect(rents.waiting).toEqual({ count: 1, cents: 8500 });
    expect(rents.upcoming).toEqual(
      hasUpcoming ? { count: 1, cents: 8500 } : { count: 0, cents: 0 },
    );
    expect(rents.expectedCents).toBe(8500 * (hasUpcoming ? 4 : 3));
    expect(rents.paidCents).toBe(8500 + 1000);
  });

  it('à traiter : retards (le plus ancien d’abord), visites à confirmer, demandes', async () => {
    const { todo } = (await get('OWNER')).json<Dashboard>();
    expect(todo.map((t) => t.kind)).toEqual([
      'LATE_PAYMENT',
      'LATE_PAYMENT',
      'VISIT',
      'VISIT',
      'APPLICATION',
    ]);
    // Un « à traiter » par bail : Leroy (deux retards, le plus ancien compte), puis Bernard.
    expect(todo[0]).toMatchObject({
      kind: 'LATE_PAYMENT',
      id: olderLateId,
      payments: 2,
      remainingCents: 7500 + 8500,
      unit: { reference: 'A1' },
      siteName: 'Moulin',
      tenant: { lastName: 'Leroy' },
      method: 'TRANSFER',
      daysLate: Math.round((today.getTime() - addMonths(monthStart, -2).getTime()) / DAY),
      lastReminderAt: today.toISOString(),
    });
    expect(todo[1]).toMatchObject({
      id: otherLateId,
      payments: 1,
      tenant: { lastName: 'Bernard' },
    });
    expect(todo.some((t) => t.id === lateId)).toBe(false);
    // Visites à confirmer, même au-delà du mois ; la confirmée et l'annulée n'y sont pas.
    expect(todo.slice(2, 4).map((t) => t.id)).toEqual([visitSoonId, visitLaterId]);
    expect(todo[4]).toMatchObject({
      id: applicationId,
      unit: { reference: 'B4', areaM2: 5, monthlyRentCents: 8500 },
      documentsToReview: 0,
    });
  });

  it('sept prochains jours : échéances, visites à venir, fin de bail ; pas l’annulée', async () => {
    const { next7Days } = (await get('OWNER')).json<Dashboard>();
    const kinds = next7Days.map((e) => `${e.kind}:${e.date}`);
    expect(kinds).toContain(`DUE:${iso(today)}`);
    expect(kinds).toContain(`LEASE_END:${iso(plusDays(3))}`);
    const visits = next7Days.filter((e) => e.kind === 'VISIT');
    expect(visits.map((v) => v.kind === 'VISIT' && v.status)).toEqual(['TO_CONFIRM', 'CONFIRMED']);
    expect(next7Days.map((e) => e.date)).toEqual([...next7Days.map((e) => e.date)].sort());
  });

  it('calendrier du mois demandé : échéances, visites, relances et fins de bail', async () => {
    const current = (await get('OWNER')).json<Dashboard>().calendar;
    expect(current.month).toBe(iso(today).slice(0, 7));
    const kindsOf = (d: Date) => current.days.find((x) => x.date === iso(d))?.kinds ?? [];
    expect(kindsOf(today)).toEqual(expect.arrayContaining(['DUE', 'REMINDER']));

    const later = addMonths(monthStart, 1);
    const next = (await get('OWNER', `?month=${iso(later).slice(0, 7)}`)).json<Dashboard>();
    expect(next.calendar.month).toBe(iso(later).slice(0, 7));
    expect(next.calendar.days.every((d) => d.date.startsWith(next.calendar.month))).toBe(true);
    // Les loyers restent ceux du mois en cours.
    expect(next.rentMonth).toBe(iso(today).slice(0, 7));
  });

  it('refuse un mois invalide ; invisible pour une autre société', async () => {
    expect((await get('OWNER', '?month=2026-13')).statusCode).toBe(400);
    expect((await get('OUTSIDER')).statusCode).toBe(404);
  });
});
