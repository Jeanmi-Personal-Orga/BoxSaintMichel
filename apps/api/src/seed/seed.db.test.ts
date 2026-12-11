import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { verifyPassword } from '../auth/passwords.ts';
import { DEMO_PASSWORD, owners } from './data.ts';
import { seedDatabase } from './seed.ts';

const prisma = new PrismaClient();
/** Jour des maquettes : jeudi 10 décembre 2026. */
const MOCKUP_DAY = new Date('2026-12-10T10:00:00Z');
afterAll(() => prisma.$disconnect());

const counts = async () => ({
  companies: await prisma.company.count(),
  units: await prisma.unit.count(),
  leases: await prisma.lease.count(),
  payments: await prisma.payment.count(),
});

describe('seed de démonstration', () => {
  it('se relance sans erreur et donne toujours la même base', async () => {
    await seedDatabase(prisma, MOCKUP_DAY);
    const first = await counts();
    await seedDatabase(prisma, MOCKUP_DAY);
    expect(await counts()).toEqual(first);
    // 13 + 24 box, 29 baux en cours et un bail à signer (maquettes).
    expect(first).toMatchObject({ companies: 2, units: 37, leases: 30 });
  });

  it('reprend les chiffres des maquettes', async () => {
    await seedDatabase(prisma, MOCKUP_DAY);
    const byStatus = async (name: string) =>
      Object.fromEntries(
        (
          await prisma.unit.groupBy({
            by: ['status'],
            where: { site: { company: { name } } },
            _count: true,
          })
        ).map((g) => [g.status, g._count]),
      );
    // Écran « Sociétés » : 13 box · 10 occupés ; 24 box · 19 occupés. 6 box libres en tout.
    expect(await byStatus('ABCSCI')).toEqual({ OCCUPIED: 10, FREE: 3 });
    expect(await byStatus('CFVSCI')).toEqual({ OCCUPIED: 19, FREE: 3, PENDING: 2 });
    expect(await prisma.tenant.count({ where: { leases: { some: { status: 'ACTIVE' } } } })).toBe(
      29,
    );
    expect(
      await prisma.site.findMany({ select: { address: true }, orderBy: { name: 'asc' } }),
    ).toEqual([{ address: '3 avenue Saint-Michel' }, { address: '12 rue du Moulin' }]);
    const a03 = await prisma.unit.findFirstOrThrow({ where: { reference: 'A03' } });
    expect(a03).toMatchObject({ monthlyRentCents: 5500 });
    expect(Number(a03.areaM2)).toBe(4);

    // Loyers de décembre : Karim Haddad et Hugo Lambert attendus, Thomas Leroy en retard.
    const december = await prisma.payment.findMany({
      where: { kind: 'RENT', period: new Date('2026-12-01T00:00:00Z'), status: { not: 'PAID' } },
      select: { status: true, lease: { select: { tenant: { select: { lastName: true } } } } },
    });
    expect(december.map((p) => `${p.lease.tenant.lastName} ${p.status}`).sort()).toEqual([
      'Haddad PENDING',
      'Lambert PENDING',
      'Leroy LATE',
    ]);
  });

  it('fait apparaître tous les statuts demandés pour les écrans', async () => {
    await seedDatabase(prisma, MOCKUP_DAY);
    const unitStatuses = await prisma.unit.groupBy({ by: ['status'], _count: true });
    expect(unitStatuses.map((s) => s.status).sort()).toEqual(['FREE', 'OCCUPIED', 'PENDING']);

    const b18 = await prisma.unit.findFirstOrThrow({
      where: { reference: 'B18' },
      include: { applications: { include: { tenant: true } } },
    });
    expect(b18.status).toBe('PENDING');
    expect(b18.applications).toMatchObject([
      { status: 'PENDING', tenant: { firstName: 'Lucas', lastName: 'Moreau' } },
    ]);

    const late = await prisma.payment.findMany({
      where: { status: 'LATE' },
      include: { lease: { include: { tenant: true } }, reminders: true },
    });
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((p) => p.lease.tenant.lastName === 'Leroy')).toBe(true);
    expect(late.some((p) => p.reminders.length > 0)).toBe(true);

    expect(await prisma.visit.count({ where: { status: 'TO_CONFIRM' } })).toBe(1);

    const sophie = await prisma.lease.findUniqueOrThrow({
      where: { paymentReference: 'LBX-A07' },
      include: { payments: true, tenant: true },
    });
    expect(sophie.tenant.lastName).toBe('Bernard');
    expect(sophie.payments.every((p) => p.status === 'PAID')).toBe(true);

    // Emails rangés (W12) : deux rangés dans le box de leur locataire, un à ranger.
    const emails = await prisma.emailMessage.findMany({
      select: { unit: { select: { reference: true } } },
      orderBy: { receivedAt: 'desc' },
    });
    expect(emails.map((e) => e.unit?.reference ?? null)).toEqual(['A03', 'A07', null]);
  });

  it('donne aux comptes de démo le mot de passe documenté', async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { email: owners.main.email } });
    expect(await verifyPassword(owner.passwordHash, DEMO_PASSWORD)).toBe(true);
  });

  it('refuse de tourner en production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(seedDatabase(prisma)).rejects.toThrow(/production/);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});
