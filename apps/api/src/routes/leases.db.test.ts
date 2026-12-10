import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { parisToday } from '../dates.ts';
import { isUniqueViolation } from '../errors.ts';
import { endDueLeases } from '../leases/lifecycle.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('leases');
const app = buildApp({ prisma });
const DAY = 24 * 60 * 60 * 1000;

type Who = 'OWNER' | 'MANAGER' | 'PARTNER' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let otherUnitId = '';
let tenantId = '';
let tenant2Id = '';

const req = (method: string, url: string, who: Who, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { authorization: `Bearer ${tokens[who]}` },
  });
const base = () => `/companies/${companyId}/leases`;

let unitCounter = 0;
const newUnit = (depositCents = 6500) =>
  prisma.unit.create({
    data: { siteId, reference: `L${++unitCounter}`, monthlyRentCents: 6500, depositCents },
  });
const unitStatus = async (id: string) =>
  (await prisma.unit.findUniqueOrThrow({ where: { id } })).status;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const today = () => parisToday();

async function draft(unitId: string, extra: object = {}) {
  const res = await req('POST', base(), 'OWNER', {
    unitId,
    tenantId,
    startDate: '2026-12-15',
    ...extra,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json<{ id: string; paymentReference: string }>();
}
const activate = (leaseId: string) => req('POST', `${base()}/${leaseId}/activate`, 'OWNER');

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: { companyId, name: 'Site baux', address: '1 rue du Test', publicSlug: `baux-${run}` },
  });
  siteId = site.id;
  const tenants = await Promise.all(
    ['un', 'deux'].map((n) =>
      prisma.tenant.create({
        data: { companyId, firstName: 'Loc', lastName: n, email: `loc-${n}-${run}@example.test` },
      }),
    ),
  );
  tenantId = tenants[0]!.id;
  tenant2Id = tenants[1]!.id;
  // Box d'une autre société : invisible pour celle-ci.
  const outsider = await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } });
  const otherSite = await prisma.site.create({
    data: { companyId: outsider.id, name: 'Ailleurs', address: 'x', publicSlug: `ailleurs-${run}` },
  });
  otherUnitId = (
    await prisma.unit.create({
      data: { siteId: otherSite.id, reference: 'X1', monthlyRentCents: 1, depositCents: 0 },
    })
  ).id;
  await app.ready();
  for (const who of ['OWNER', 'MANAGER', 'PARTNER', 'OUTSIDER'] as const) {
    tokens[who] = app.jwt.sign({ sub: users[who].id }, { expiresIn: 600 });
  }
});

afterAll(async () => {
  await app.close();
  await prisma.auditLog.deleteMany({ where: { companyId } });
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('création d’un bail brouillon', () => {
  it('reprend le loyer et le dépôt du box ; le box passe en attente', async () => {
    const unit = await newUnit();
    const res = await req('POST', base(), 'MANAGER', {
      unitId: unit.id,
      tenantId,
      startDate: '2026-12-15',
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({
      status: 'DRAFT',
      monthlyRentCents: 6500,
      depositCents: 6500,
      paymentDay: 1,
      paymentReference: `LBX-${unit.reference}`,
      unit: { reference: unit.reference, status: 'PENDING' },
    });
    expect(await unitStatus(unit.id)).toBe('PENDING');
  });

  it('accepte un loyer, un dépôt et un jour de paiement différents', async () => {
    const unit = await newUnit();
    const res = await req('POST', base(), 'OWNER', {
      unitId: unit.id,
      tenantId,
      startDate: '2027-01-01',
      endDate: '2027-06-30',
      monthlyRentCents: 7000,
      depositCents: 0,
      paymentDay: 5,
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ monthlyRentCents: 7000, depositCents: 0, paymentDay: 5 });
  });

  it('droits : l’associé ne crée pas ; box ou locataire d’une autre société introuvables', async () => {
    const unit = await newUnit();
    const body = { unitId: unit.id, tenantId, startDate: '2026-12-15' };
    expect((await req('POST', base(), 'PARTNER', body)).statusCode).toBe(403);
    expect((await req('POST', base(), 'OUTSIDER', body)).statusCode).toBe(404);
    expect(
      (await req('POST', base(), 'OWNER', { ...body, unitId: otherUnitId })).json(),
    ).toMatchObject({ error: { code: 'NOT_FOUND' } });
    expect(await unitStatus(unit.id)).toBe('FREE');
  });

  it('refuse des dates incohérentes et un jour de paiement hors 1 à 28', async () => {
    const unit = await newUnit();
    for (const extra of [
      { endDate: '2026-12-01' },
      { paymentDay: 31 },
      { startDate: '15/12/2026' },
    ]) {
      const res = await req('POST', base(), 'OWNER', {
        unitId: unit.id,
        tenantId,
        startDate: '2026-12-15',
        ...extra,
      });
      expect(res.statusCode, JSON.stringify(extra)).toBe(400);
    }
  });

  it('un seul bail en cours par box, même pour deux requêtes simultanées', async () => {
    const unit = await newUnit();
    const body = (t: string) => ({ unitId: unit.id, tenantId: t, startDate: '2026-12-15' });
    const results = await Promise.all([
      req('POST', base(), 'OWNER', body(tenantId)),
      req('POST', base(), 'MANAGER', body(tenant2Id)),
    ]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const refused = results.find((r) => r.statusCode === 409)!;
    expect(refused.json().error).toMatchObject({ code: 'UNIT_ALREADY_LEASED' });
    expect(refused.json().error.message).toContain('brouillon');
    expect(await prisma.lease.count({ where: { unitId: unit.id } })).toBe(1);
  });

  it('refuse un box gardé par la demande en attente d’un autre candidat', async () => {
    const unit = await newUnit();
    await prisma.application.create({
      data: { unitId: unit.id, tenantId: tenant2Id, mode: 'REQUEST' },
    });
    const res = await req('POST', base(), 'OWNER', {
      unitId: unit.id,
      tenantId,
      startDate: '2026-12-15',
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('UNIT_NOT_AVAILABLE');
  });
});

describe('modification d’un brouillon', () => {
  it('modifie dates, loyer, dépôt ; refuse une fin avant le début', async () => {
    const lease = await draft((await newUnit()).id);
    const res = await req('PATCH', `${base()}/${lease.id}`, 'MANAGER', {
      startDate: '2027-01-01',
      monthlyRentCents: 7200,
      paymentDay: 5,
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      startDate: '2027-01-01T00:00:00.000Z',
      monthlyRentCents: 7200,
      paymentDay: 5,
      paymentReference: lease.paymentReference,
    });
    const bad = await req('PATCH', `${base()}/${lease.id}`, 'OWNER', { endDate: '2026-12-31' });
    expect(bad.statusCode).toBe(400);
    expect(
      (await req('PATCH', `${base()}/${lease.id}`, 'PARTNER', { paymentDay: 2 })).statusCode,
    ).toBe(403);
  });

  it('un bail actif ne se modifie plus', async () => {
    const lease = await draft((await newUnit()).id);
    expect((await activate(lease.id)).statusCode).toBe(200);
    const res = await req('PATCH', `${base()}/${lease.id}`, 'OWNER', { monthlyRentCents: 1 });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('LEASE_NOT_DRAFT');
  });
});

describe('activation', () => {
  it('crée le dépôt et le premier loyer, dus au début du bail ; box occupé ; journal', async () => {
    const unit = await newUnit();
    const lease = await draft(unit.id, { startDate: '2026-12-15' });
    const res = await activate(lease.id);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ status: 'ACTIVE', unit: { status: 'OCCUPIED' } });
    expect(body.signedAt).not.toBeNull();
    expect(body.payments).toEqual([
      expect.objectContaining({
        kind: 'DEPOSIT',
        period: null,
        dueDate: '2026-12-15T00:00:00.000Z',
        amountDueCents: 6500,
        status: 'PENDING',
      }),
      expect.objectContaining({
        kind: 'RENT',
        period: '2026-12-01T00:00:00.000Z',
        dueDate: '2026-12-15T00:00:00.000Z',
        amountDueCents: 6500,
      }),
    ]);
    expect(await unitStatus(unit.id)).toBe('OCCUPIED');
    expect(
      await prisma.auditLog.count({ where: { entityId: lease.id, action: 'LEASE_ACTIVATED' } }),
    ).toBe(1);
  });

  it('sans dépôt de garantie : seulement le loyer', async () => {
    const lease = await draft((await newUnit(0)).id);
    const res = await activate(lease.id);
    expect(res.json().payments.map((p: { kind: string }) => p.kind)).toEqual(['RENT']);
  });

  it('l’associé ne peut pas activer', async () => {
    const lease = await draft((await newUnit()).id);
    expect((await req('POST', `${base()}/${lease.id}/activate`, 'PARTNER')).statusCode).toBe(403);
  });

  it('deux activations simultanées du même bail : une seule passe, un seul dépôt', async () => {
    const lease = await draft((await newUnit()).id);
    const results = await Promise.all([activate(lease.id), activate(lease.id)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.statusCode === 409)!.json().error.code).toBe('LEASE_NOT_DRAFT');
    expect(await prisma.payment.count({ where: { leaseId: lease.id, kind: 'DEPOSIT' } })).toBe(1);
    expect(await prisma.payment.count({ where: { leaseId: lease.id } })).toBe(2);
  });

  it('deux brouillons du même box activés en même temps : un seul bail actif', async () => {
    // Deux brouillons ne peuvent pas naître par l'API : on les crée directement en base.
    const unit = await newUnit();
    const drafts = await Promise.all(
      [tenantId, tenant2Id].map((t, i) =>
        prisma.lease.create({
          data: {
            unitId: unit.id,
            tenantId: t,
            startDate: new Date('2026-12-15'),
            monthlyRentCents: 6500,
            depositCents: 6500,
            paymentReference: `LBX-DOUBLE-${run}-${i}`,
          },
        }),
      ),
    );
    const results = await Promise.all(drafts.map((d) => activate(d.id)));
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const refused = results.find((r) => r.statusCode === 409)!.json().error;
    expect(refused.code).toBe('UNIT_ALREADY_LEASED');
    expect(refused.message).toContain(unit.reference);
    expect(await prisma.lease.count({ where: { unitId: unit.id, status: 'ACTIVE' } })).toBe(1);
    // L'échéance du bail refusé a été annulée avec lui.
    expect(await prisma.payment.count({ where: { lease: { unitId: unit.id } } })).toBe(2);
    // Une nouvelle tentative, plus tard, reçoit le même message.
    const loser = drafts[results[0]!.statusCode === 409 ? 0 : 1]!;
    expect((await activate(loser.id)).json().error.code).toBe('UNIT_ALREADY_LEASED');
  });

  it('la base refuse elle-même un second bail actif et un second dépôt (index partiels)', async () => {
    const unit = await newUnit();
    const lease = await draft(unit.id);
    await activate(lease.id);
    const second = prisma.lease.create({
      data: {
        unitId: unit.id,
        tenantId: tenant2Id,
        startDate: new Date('2027-01-01'),
        monthlyRentCents: 1,
        depositCents: 0,
        status: 'ACTIVE',
        paymentReference: `LBX-INDEX-${run}`,
      },
    });
    expect(isUniqueViolation(await second.catch((e: unknown) => e))).toBe(true);
    const deposit = prisma.payment.create({
      data: { leaseId: lease.id, kind: 'DEPOSIT', amountDueCents: 1, dueDate: new Date() },
    });
    expect(isUniqueViolation(await deposit.catch((e: unknown) => e))).toBe(true);
  });
});

describe('fin du bail', () => {
  it('date passée : terminé tout de suite, box libre, pièces supprimées 3 mois après', async () => {
    const unit = await newUnit();
    const application = await prisma.application.create({
      data: {
        unitId: unit.id,
        tenantId,
        mode: 'REQUEST',
        status: 'ACCEPTED',
        documents: {
          create: {
            companyId,
            type: 'ID_DOCUMENT',
            fileKey: `cni-${run}`,
            mimeType: 'image/jpeg',
            sizeBytes: 1,
          },
        },
      },
    });
    const lease = await draft(unit.id, { startDate: '2026-11-01' });
    await activate(lease.id);
    const res = await req('POST', `${base()}/${lease.id}/end`, 'MANAGER', {
      endDate: '2026-12-01',
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      status: 'ENDED',
      endDate: '2026-12-01T00:00:00.000Z',
      unit: { status: 'FREE' },
    });
    const doc = await prisma.document.findFirstOrThrow({
      where: { applicationId: application.id },
    });
    expect(doc.deleteAfter?.toISOString()).toBe('2027-03-01T00:00:00.000Z');
    expect(
      await prisma.auditLog.count({ where: { entityId: lease.id, action: 'LEASE_ENDED' } }),
    ).toBe(1);
  });

  it('date à venir : reste actif, la tâche quotidienne le termine ce jour-là', async () => {
    const unit = await newUnit();
    const lease = await draft(unit.id, { startDate: iso(today()) });
    await activate(lease.id);
    const end = iso(new Date(today().getTime() + 10 * DAY));
    const res = await req('POST', `${base()}/${lease.id}/end`, 'OWNER', { endDate: end });
    expect(res.json()).toMatchObject({ status: 'ACTIVE', endDate: `${end}T00:00:00.000Z` });
    expect(await unitStatus(unit.id)).toBe('OCCUPIED');

    await endDueLeases(prisma, new Date(Date.now() + 5 * DAY));
    expect((await prisma.lease.findUniqueOrThrow({ where: { id: lease.id } })).status).toBe(
      'ACTIVE',
    );
    await endDueLeases(prisma, new Date(Date.now() + 11 * DAY));
    expect((await prisma.lease.findUniqueOrThrow({ where: { id: lease.id } })).status).toBe(
      'ENDED',
    );
    expect(await unitStatus(unit.id)).toBe('FREE');
  });

  it('un nouveau bail peut suivre sur le même box, avec une nouvelle référence', async () => {
    const unit = await newUnit();
    const first = await draft(unit.id, { startDate: '2026-10-01' });
    await activate(first.id);
    await req('POST', `${base()}/${first.id}/end`, 'OWNER', { endDate: '2026-11-30' });
    const second = await draft(unit.id, { tenantId: tenant2Id, startDate: '2026-12-01' });
    expect(second.paymentReference).toBe(`${first.paymentReference}-2`);
    expect((await activate(second.id)).statusCode).toBe(200);
  });

  it('refusé pour un brouillon, avant le début, ou par l’associé', async () => {
    const lease = await draft((await newUnit()).id, { startDate: '2026-12-15' });
    const onDraft = await req('POST', `${base()}/${lease.id}/end`, 'OWNER', {
      endDate: '2026-12-20',
    });
    expect(onDraft.json().error.code).toBe('LEASE_NOT_ACTIVE');
    await activate(lease.id);
    expect(
      (await req('POST', `${base()}/${lease.id}/end`, 'OWNER', { endDate: '2026-12-01' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await req('POST', `${base()}/${lease.id}/end`, 'PARTNER', { endDate: '2026-12-20' }))
        .statusCode,
    ).toBe(403);
  });
});

describe('lecture', () => {
  it('liste filtrable ; détail avec échéances ; invisible hors de la société', async () => {
    const lease = await draft((await newUnit()).id);
    await activate(lease.id);
    const active = await req('GET', `${base()}?status=ACTIVE&tenantId=${tenantId}`, 'PARTNER');
    expect(active.statusCode).toBe(200);
    const items = active.json().items as { id: string; status: string }[];
    expect(items.some((l) => l.id === lease.id)).toBe(true);
    expect(items.every((l) => l.status === 'ACTIVE')).toBe(true);
    const bySite = await req('GET', `${base()}?siteId=${siteId}`, 'OWNER');
    expect(bySite.json().items.length).toBeGreaterThan(items.length - 1);

    const detail = await req('GET', `${base()}/${lease.id}`, 'PARTNER');
    expect(detail.json().payments).toHaveLength(2);
    expect((await req('GET', `${base()}/${lease.id}`, 'OUTSIDER')).statusCode).toBe(404);
    const outsiderCompany = await prisma.company.findFirstOrThrow({
      where: { name: `Autre ${run}` },
    });
    const leak = await req(
      'GET',
      `/companies/${outsiderCompany.id}/leases/${lease.id}`,
      'OUTSIDER',
    );
    expect(leak.statusCode).toBe(404);
  });
});
