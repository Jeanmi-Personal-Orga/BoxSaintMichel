import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';
import { newPaymentReference } from './reference.ts';

const prisma = new PrismaClient();
const run = runId('reference');
const fixtures = { tenantId: '', unitIds: [] as string[] };

beforeAll(async () => {
  const { company } = await createCompanyWithRoles(prisma, run);
  const tenant = await prisma.tenant.findFirstOrThrow({ where: { companyId: company.id } });
  const site = await prisma.site.create({
    data: { companyId: company.id, name: `Site ${run}`, address: '1 rue du Test', publicSlug: run },
  });
  for (const reference of ['R1', 'R2']) {
    const unit = await prisma.unit.create({
      data: { siteId: site.id, reference, monthlyRentCents: 6500, depositCents: 6500 },
    });
    fixtures.unitIds.push(unit.id);
  }
  fixtures.tenantId = tenant.id;
});

afterAll(async () => {
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('référence de virement', () => {
  it('donne deux références différentes à deux baux créés en même temps', async () => {
    // Même nom de box (deux sociétés en vrai) : le premier reçoit la base, le second « -2 ».
    const box = `Z-${run}`;
    const create = (unitId: string) =>
      prisma.$transaction(async (tx) => {
        const paymentReference = await newPaymentReference(tx, box);
        // Laisse à l'autre transaction le temps de lire avant que celle-ci écrive.
        await new Promise((resolve) => setTimeout(resolve, 100));
        return tx.lease.create({
          data: {
            unitId,
            tenantId: fixtures.tenantId,
            startDate: new Date('2026-12-15'),
            monthlyRentCents: 6500,
            depositCents: 6500,
            paymentReference,
          },
          select: { paymentReference: true },
        });
      });
    const leases = await Promise.all(fixtures.unitIds.map(create));
    const base = `LBX-${box.toUpperCase()}`;
    expect(leases.map((l) => l.paymentReference).sort()).toEqual([base, `${base}-2`]);
  });
});
