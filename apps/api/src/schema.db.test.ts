import { Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Tests d'intégration : base PostgreSQL migrée (npm run test:db, via docker compose).
const prisma = new PrismaClient();
const run = `t${Date.now()}`;

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

let companyId = '';
let userId = '';
let unitId = '';
let tenantId = '';

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { email: `${run}@example.test`, passwordHash: 'x', firstName: 'Ana', lastName: 'Test' },
  });
  userId = user.id;
  const company = await prisma.company.create({
    data: {
      name: `SCI ${run}`,
      memberships: { create: { userId, role: 'OWNER' } },
      sites: {
        create: {
          name: 'Site test',
          address: '1 rue du Test',
          publicSlug: `site-${run}`,
          units: { create: { reference: 'A01', monthlyRentCents: 9000 } },
        },
      },
      tenants: {
        create: { firstName: 'Léo', lastName: 'Locataire', email: `loc-${run}@example.test` },
      },
    },
    include: { sites: { include: { units: true } }, tenants: true },
  });
  companyId = company.id;
  unitId = company.sites[0]!.units[0]!.id;
  tenantId = company.tenants[0]!.id;
});

afterAll(async () => {
  await prisma.payment.deleteMany({ where: { lease: { unitId } } });
  await prisma.lease.deleteMany({ where: { unitId } });
  await prisma.company.deleteMany({ where: { id: companyId } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

describe('schéma Prisma (base migrée)', () => {
  it('crée un box FREE, de type BOX, avec un dépôt à 0 par défaut', async () => {
    const unit = await prisma.unit.findUniqueOrThrow({ where: { id: unitId } });
    expect(unit).toMatchObject({ status: 'FREE', type: 'BOX', depositCents: 0 });
  });

  it("refuse deux adhésions d'un même utilisateur à une même société", async () => {
    await expect(
      prisma.membership.create({ data: { userId, companyId, role: 'PARTNER' } }),
    ).rejects.toSatisfy(isUniqueViolation);
  });

  it('refuse deux box avec la même référence sur un site', async () => {
    const { siteId } = await prisma.unit.findUniqueOrThrow({ where: { id: unitId } });
    await expect(
      prisma.unit.create({ data: { siteId, reference: 'A01', monthlyRentCents: 1 } }),
    ).rejects.toSatisfy(isUniqueViolation);
  });

  it('impose une référence de virement unique par bail', async () => {
    const data = {
      unitId,
      tenantId,
      startDate: new Date('2027-01-01'),
      monthlyRentCents: 9000,
      depositCents: 9000,
      paymentReference: `LBX-${run}`,
    };
    const lease = await prisma.lease.create({ data });
    expect(lease).toMatchObject({ status: 'DRAFT', signatureMode: 'PAPER', paymentDay: 1 });
    await expect(prisma.lease.create({ data })).rejects.toSatisfy(isUniqueViolation);
  });

  it("ne crée qu'une échéance par bail, type et mois, et qu'une relance par niveau", async () => {
    const lease = await prisma.lease.findFirstOrThrow({ where: { unitId } });
    const period = new Date('2027-02-01');
    const payment = await prisma.payment.create({
      data: { leaseId: lease.id, period, amountDueCents: 9000, dueDate: period },
    });
    await expect(
      prisma.payment.create({
        data: { leaseId: lease.id, period, amountDueCents: 9000, dueDate: period },
      }),
    ).rejects.toSatisfy(isUniqueViolation);

    await prisma.reminder.create({ data: { paymentId: payment.id, level: 1 } });
    await expect(
      prisma.reminder.create({ data: { paymentId: payment.id, level: 1 } }),
    ).rejects.toSatisfy(isUniqueViolation);
  });

  it("n'accepte qu'un seul bail actif par box (index partiel)", async () => {
    const base = { unitId, tenantId, startDate: new Date('2027-03-01'), monthlyRentCents: 9000 };
    await prisma.lease.create({
      data: { ...base, depositCents: 0, paymentReference: `LBX-${run}-A`, status: 'ACTIVE' },
    });
    // Un second bail actif est refusé ; un bail terminé reste possible.
    await expect(
      prisma.lease.create({
        data: { ...base, depositCents: 0, paymentReference: `LBX-${run}-B`, status: 'ACTIVE' },
      }),
    ).rejects.toSatisfy(isUniqueViolation);
    await prisma.lease.create({
      data: { ...base, depositCents: 0, paymentReference: `LBX-${run}-C`, status: 'ENDED' },
    });
  });

  it("n'accepte qu'un seul dépôt de garantie par bail (index partiel)", async () => {
    const lease = await prisma.lease.findFirstOrThrow({ where: { unitId, status: 'DRAFT' } });
    const deposit = {
      leaseId: lease.id,
      kind: 'DEPOSIT' as const,
      amountDueCents: 9000,
      dueDate: new Date('2027-01-01'),
    };
    await prisma.payment.create({ data: deposit });
    await expect(prisma.payment.create({ data: deposit })).rejects.toSatisfy(isUniqueViolation);
  });

  it('empêche de supprimer un box qui a un bail (historique conservé)', async () => {
    await expect(prisma.unit.delete({ where: { id: unitId } })).rejects.toThrow();
  });
});
