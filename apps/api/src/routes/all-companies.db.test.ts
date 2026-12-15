import type { CompanyOverview, Dashboard } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { addMonths, toDay } from '../leases/lifecycle.ts';
import { createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('all-companies');
const app = buildApp({ prisma, mailer: createMemoryMailer() });

const today = parisToday();
const monthStart = toDay(`${today.toISOString().slice(0, 7)}-01`);
/** Julien : propriétaire d'ABC, associé de CFV ; une troisième société ne le concerne pas. */
const ids = { abc: '', cfv: '', other: '' };
const tokens = { julien: '', anne: '' };

const get = (url: string, token = tokens.julien) =>
  app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });

/** Société avec un site, un box loué et un loyer du mois dans l'état donné. */
async function company(
  name: string,
  members: { userId: string; role: 'OWNER' | 'PARTNER' }[],
  rent: { status: 'PAID' | 'LATE'; cents: number },
) {
  const c = await prisma.company.create({
    data: {
      name: `${name} ${run}`,
      address: `1 rue ${name}`,
      inboundEmail: `${name.toLowerCase()}-${run}@loumybox.test`,
      memberships: { create: members },
    },
  });
  const site = await prisma.site.create({
    data: { companyId: c.id, name: `Site ${name}`, address: 'x', publicSlug: `${name}-${run}` },
  });
  const [unit] = await Promise.all([
    prisma.unit.create({
      data: {
        siteId: site.id,
        reference: `${name}1`,
        monthlyRentCents: rent.cents,
        depositCents: 0,
        status: 'OCCUPIED',
      },
    }),
    prisma.unit.create({
      data: { siteId: site.id, reference: `${name}2`, monthlyRentCents: 5000, depositCents: 0 },
    }),
  ]);
  const tenant = await prisma.tenant.create({
    data: {
      companyId: c.id,
      firstName: 'Loc',
      lastName: name,
      email: `loc-${name}-${run}@example.test`,
    },
  });
  const lease = await prisma.lease.create({
    data: {
      unitId: unit.id,
      tenantId: tenant.id,
      startDate: addMonths(monthStart, -2),
      monthlyRentCents: rent.cents,
      depositCents: 0,
      paymentDay: 1,
      paymentReference: `ALL-${name}-${run}`,
      status: 'ACTIVE',
    },
  });
  await prisma.payment.create({
    data: {
      leaseId: lease.id,
      kind: 'RENT',
      period: monthStart,
      dueDate: monthStart,
      amountDueCents: rent.cents,
      amountPaidCents: rent.status === 'PAID' ? rent.cents : 0,
      status: rent.status,
    },
  });
  return c.id;
}

beforeAll(async () => {
  const julien = await createUser(prisma, `julien-${run}@example.test`);
  const anne = await createUser(prisma, `anne-${run}@example.test`);
  ids.abc = await company('ABC', [{ userId: julien.id, role: 'OWNER' }], {
    status: 'PAID',
    cents: 8500,
  });
  ids.cfv = await company(
    'CFV',
    [
      { userId: anne.id, role: 'OWNER' },
      { userId: julien.id, role: 'PARTNER' },
    ],
    { status: 'LATE', cents: 9500 },
  );
  ids.other = await company('ZZZ', [{ userId: anne.id, role: 'OWNER' }], {
    status: 'LATE',
    cents: 1000,
  });
  await prisma.invitation.createMany({
    data: [ids.abc, ids.cfv].map((companyId) => ({
      companyId,
      email: `invite-${companyId}-${run}@example.test`,
      role: 'PARTNER' as const,
      tokenHash: `hash-${companyId}`,
      expiresAt: addMonths(today, 1),
    })),
  });
  await app.ready();
  const login = async (email: string) =>
    (
      await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'motdepasse1' },
      })
    ).json().accessToken as string;
  tokens.julien = await login(julien.email);
  tokens.anne = await login(anne.email);
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W21 : vue « Toutes les sociétés »', () => {
  it('le tableau de bord additionne ses sociétés, et seulement elles', async () => {
    const res = await get('/me/dashboard');
    expect(res.statusCode).toBe(200);
    const d = res.json<Dashboard>();
    expect(d.units).toMatchObject({ total: 4, OCCUPIED: 2, FREE: 2, sites: 2 });
    expect(d.rents.expectedCents).toBe(18000);
    expect(d.rents.paid).toEqual({ count: 1, cents: 8500 });
    expect(d.rents.late).toEqual({ count: 1, cents: 9500 });
    // Les onglets de la carte des loyers : une entrée par société, par nom.
    expect(d.companies!.map((c) => [c.id, c.rents.paidCents, c.rents.late.count])).toEqual([
      [ids.abc, 8500, 0],
      [ids.cfv, 0, 1],
    ]);
    // Chaque chose à traiter dit à quelle société elle appartient.
    const late = d.todo.filter((t) => t.kind === 'LATE_PAYMENT');
    expect(late.map((t) => t.companyId)).toEqual([ids.cfv]);

    // Le tableau de bord d'une société ne donne pas la liste des sociétés.
    const one = (await get(`/companies/${ids.abc}/dashboard`)).json<Dashboard>();
    expect(one.companies).toBeUndefined();
    expect(one.units.total).toBe(2);
  });

  it('le suivi des paiements réunit ses sociétés, chaque ligne avec la sienne', async () => {
    const month = monthStart.toISOString().slice(0, 7);
    const res = await get(`/me/payments?month=${month}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.totals).toMatchObject({ count: 2, paidCents: 8500, lateCents: 9500 });
    expect(
      body.items.map((i: { company: { name: string }; lease: { unit: { site: object } } }) => [
        i.company.name,
        Object.keys(i.lease.unit.site).sort(),
      ]),
    ).toEqual(
      expect.arrayContaining([
        [`ABC ${run}`, ['id', 'name']],
        [`CFV ${run}`, ['id', 'name']],
      ]),
    );
    const late = (await get(`/me/payments?month=${month}&status=LATE`)).json();
    expect(late.items.map((i: { company: { id: string } }) => i.company.id)).toEqual([ids.cfv]);
    // Le suivi d'une société reste sans colonne société.
    const one = (await get(`/companies/${ids.abc}/payments?month=${month}`)).json();
    expect(one.items[0].company).toBeUndefined();
    expect((await get('/me/payments')).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/me/payments' })).statusCode).toBe(401);
  });

  it('la page Sociétés : sites, box, membres ; invitations pour le propriétaire seulement', async () => {
    const res = await get('/me/companies');
    expect(res.statusCode).toBe(200);
    const items = res.json<{ items: CompanyOverview[] }>().items;
    expect(items.map((c) => [c.name, c.role])).toEqual([
      [`ABC ${run}`, 'OWNER'],
      [`CFV ${run}`, 'PARTNER'],
    ]);
    const [abc, cfv] = items;
    expect(abc).toMatchObject({
      address: '1 rue ABC',
      inboundEmail: `abc-${run}@loumybox.test`,
      sites: [{ name: 'Site ABC' }],
      units: { total: 2, occupied: 1 },
      members: [],
    });
    expect(abc!.invitations).toHaveLength(1);
    // Associé de CFV : il voit la propriétaire, pas les invitations.
    expect(cfv!.members).toEqual([
      expect.objectContaining({ role: 'OWNER', firstName: 'Test', lastName: `anne-${run}` }),
    ]);
    expect(cfv!.invitations).toEqual([]);

    const anne = (await get('/me/companies', tokens.anne)).json<{ items: CompanyOverview[] }>();
    expect(anne.items.map((c) => c.name)).toEqual([`CFV ${run}`, `ZZZ ${run}`]);
    expect(anne.items[0]!.members).toEqual([
      expect.objectContaining({ role: 'PARTNER', lastName: `julien-${run}` }),
    ]);
  });
});
