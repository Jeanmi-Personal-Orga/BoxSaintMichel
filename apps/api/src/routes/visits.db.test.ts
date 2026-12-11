import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { addDays, parisClock, parisDateTime } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';
import { markPastVisits, sendVisitReminders } from '../visits/jobs.ts';

const prisma = new PrismaClient();
const run = runId('visits');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });

let owner = '';
let partner = '';
let visitor = '';
let other = '';
let visitorId = '';
let companyId = '';
let siteId = '';
let slug = '';
let unitId = '';

const req = (method: string, url: string, token: string | null, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
const settingsUrl = () => `/companies/${companyId}/sites/${siteId}/visit-settings`;
const slots = async () =>
  (await req('GET', `/public/sites/${slug}/visit-slots`, null)).json().slots as {
    startsAt: string;
  }[];
const subjects = () => mailer.sent.map((m) => `${m.to} | ${m.subject}`);
const SETTINGS = {
  isEnabled: true,
  requiresConfirmation: true,
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  timeRanges: [{ start: '08:00', end: '20:00' }],
  durationMinutes: 20,
  minNoticeHours: 0,
  visitorInstructions: 'Sonnez au portail, box au fond à gauche.',
};

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Box Saint-Michel',
      address: '3 avenue Saint-Michel',
      publicSlug: `v-${run}`,
      isPublic: true,
    },
  });
  siteId = site.id;
  slug = site.publicSlug;
  unitId = (
    await prisma.unit.create({
      data: { siteId, reference: 'B21', monthlyRentCents: 9000, depositCents: 9000 },
    })
  ).id;
  await app.ready();
  const sign = (id: string) => app.jwt.sign({ sub: id }, { expiresIn: 600 });
  owner = sign(users.OWNER.id);
  partner = sign(users.PARTNER.id);
  const v = await createUser(prisma, `nicolas-${run}@example.test`);
  visitorId = v.id;
  visitor = sign(v.id);
  other = sign((await createUser(prisma, `ines-${run}@example.test`)).id);
});

afterAll(async () => {
  await app.close();
  await prisma.visit.deleteMany({ where: { siteId } });
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W9 : réglages des visites', () => {
  it('désactivées par défaut ; le propriétaire les règle ; la page publique suit', async () => {
    expect((await req('GET', settingsUrl(), partner)).json()).toMatchObject({ isEnabled: false });
    expect((await req('GET', `/public/sites/${slug}/visit-slots`, null)).json().error.code).toBe(
      'VISITS_DISABLED',
    );
    expect((await req('PUT', settingsUrl(), partner, SETTINGS)).statusCode).toBe(403);
    const empty = await req('PUT', settingsUrl(), owner, { ...SETTINGS, weekdays: [] });
    expect(empty.statusCode).toBe(400);
    const res = await req('PUT', settingsUrl(), owner, SETTINGS);
    expect(res.json()).toMatchObject({ isEnabled: true, durationMinutes: 20 });
    expect((await slots()).length).toBeGreaterThan(0);
  });
});

describe('critère W9 : demande, confirmation, autre créneau, annulation', () => {
  let visitId = '';

  it('le visiteur connecté réserve un créneau libre, le propriétaire est prévenu', async () => {
    const [first, second] = await slots();
    expect(
      (await req('POST', `/public/sites/${slug}/visits`, null, { startsAt: first!.startsAt }))
        .statusCode,
    ).toBe(401);
    const odd = new Date(new Date(first!.startsAt).getTime() + 7 * 60_000).toISOString();
    expect(
      (await req('POST', `/public/sites/${slug}/visits`, visitor, { startsAt: odd })).json().error
        .code,
    ).toBe('SLOT_UNAVAILABLE');

    const res = await req('POST', `/public/sites/${slug}/visits`, visitor, {
      startsAt: first!.startsAt,
      unitId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ status: 'TO_CONFIRM', unit: { reference: 'B21' } });
    visitId = res.json().id;
    expect(
      subjects().some((s) => s.startsWith(`owner-${run}@example.test | Demande de visite le`)),
    ).toBe(true);
    expect(subjects()).toContain(
      `nicolas-${run}@example.test | Votre demande de visite est envoyée`,
    );
    expect((await slots())[0]!.startsAt).toBe(second!.startsAt);

    expect(
      (
        await req('POST', `/public/sites/${slug}/visits`, visitor, { startsAt: second!.startsAt })
      ).json().error.code,
    ).toBe('VISIT_ALREADY_PLANNED');
    expect(
      (
        await req('POST', `/public/sites/${slug}/visits`, other, { startsAt: first!.startsAt })
      ).json().error.code,
    ).toBe('SLOT_UNAVAILABLE');
  });

  it('le propriétaire confirme, puis propose un autre créneau que le visiteur accepte', async () => {
    const list = (await req('GET', `/companies/${companyId}/visits`, partner)).json().items;
    expect(list.map((v: { id: string }) => v.id)).toContain(visitId);
    expect(
      (await req('POST', `/companies/${companyId}/visits/${visitId}/confirm`, partner)).statusCode,
    ).toBe(403);
    expect(
      (await req('POST', `/companies/${companyId}/visits/${visitId}/confirm`, owner)).json().status,
    ).toBe('CONFIRMED');
    const confirmed = mailer.sent.find(
      (m) => m.to === `nicolas-${run}@example.test` && m.subject.startsWith('Visite confirmée le'),
    );
    expect(confirmed?.text).toContain('Sonnez au portail');
    expect(confirmed?.fromName).toMatch(/ via Loumybox$/);

    const later = (await slots()).at(-1)!.startsAt;
    const proposed = await req(
      'POST',
      `/companies/${companyId}/visits/${visitId}/propose-slot`,
      owner,
      {
        startsAt: later,
        message: 'Je ne suis pas disponible le matin.',
      },
    );
    expect(proposed.json()).toMatchObject({ status: 'RESCHEDULED', proposedStartsAt: later });
    expect(
      subjects().some(
        (s) => s === `nicolas-${run}@example.test | Un autre créneau vous est proposé`,
      ),
    ).toBe(true);
    expect((await slots()).map((s) => s.startsAt)).not.toContain(later);

    const accepted = await req('POST', `/me/visits/${visitId}/accept-slot`, visitor);
    expect(accepted.json()).toMatchObject({
      status: 'CONFIRMED',
      startsAt: later,
      proposedStartsAt: null,
    });
    expect((await req('POST', `/me/visits/${visitId}/accept-slot`, other)).statusCode).toBe(404);
    expect(
      subjects().some((s) => s.startsWith(`owner-${run}@example.test | Visite confirmée le`)),
    ).toBe(true);
  });

  it('le visiteur annule ; plus rien à faire ensuite', async () => {
    const res = await req('POST', `/me/visits/${visitId}/cancel`, visitor, {
      message: 'Empêchement.',
    });
    expect(res.json().status).toBe('CANCELLED');
    expect(subjects().some((s) => s.startsWith(`owner-${run}@example.test | Visite du `))).toBe(
      true,
    );
    expect(
      (await req('POST', `/companies/${companyId}/visits/${visitId}/confirm`, owner)).json().error
        .code,
    ).toBe('VISIT_NOT_OPEN');
    expect((await req('GET', '/me/visits', visitor)).json().items[0]).toMatchObject({
      id: visitId,
      status: 'CANCELLED',
    });
  });

  it('sans confirmation manuelle, la visite est confirmée d’office', async () => {
    await req('PUT', settingsUrl(), owner, { ...SETTINGS, requiresConfirmation: false });
    const [slot] = await slots();
    const res = await req('POST', `/public/sites/${slug}/visits`, other, {
      startsAt: slot!.startsAt,
    });
    expect(res.json().status).toBe('CONFIRMED');
    expect(
      subjects().some((s) => s.startsWith(`ines-${run}@example.test | Visite confirmée le`)),
    ).toBe(true);
    const cancelled = await req(
      'POST',
      `/companies/${companyId}/visits/${res.json().id}/cancel`,
      owner,
      { message: 'Portail en travaux.' },
    );
    expect(cancelled.json().status).toBe('CANCELLED');
    expect(subjects().some((s) => s.startsWith(`ines-${run}@example.test | Visite du `))).toBe(
      true,
    );
  });
});

describe('critère W9 : rappel la veille et visites passées', () => {
  it('rappel à 18 h pour les visites confirmées du lendemain, une seule fois', async () => {
    const now = new Date();
    const tomorrow = addDays(parisClock(now).day, 1);
    const startsAt = parisDateTime(tomorrow, '10:00');
    const visit = await prisma.visit.create({
      data: {
        siteId,
        visitorId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 20 * 60_000),
        status: 'CONFIRMED',
      },
    });
    expect(await sendVisitReminders(prisma, mailer, now)).toBeGreaterThanOrEqual(1);
    const reminder = mailer.sent.find(
      (m) => m.to === `nicolas-${run}@example.test` && m.subject.startsWith('Rappel'),
    );
    expect(reminder?.text).toContain('3 avenue Saint-Michel');
    expect(await sendVisitReminders(prisma, mailer, now)).toBe(0);

    expect(
      await markPastVisits(prisma, new Date(startsAt.getTime() + 3600_000)),
    ).toBeGreaterThanOrEqual(1);
    expect((await prisma.visit.findUniqueOrThrow({ where: { id: visit.id } })).status).toBe('PAST');
  });
});
