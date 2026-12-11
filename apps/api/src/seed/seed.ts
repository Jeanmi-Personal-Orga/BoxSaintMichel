import { fileURLToPath } from 'node:url';
import { type Prisma, PrismaClient } from '@prisma/client';
import { hashPassword } from '../auth/passwords.ts';
import {
  companies,
  dayOf,
  demoEmails,
  DEMO_PASSWORD,
  monthStart,
  owners,
  remindersDue,
  type SeedPerson,
  tenants,
  unpaidStatus,
} from './data.ts';

const PAYMENT_DAY = 5;

/** Vide toutes les tables métier (pas la table des migrations). */
async function truncateAll(prisma: PrismaClient) {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const list = rows.map((r) => `"${r.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE`);
}

const user = (p: SeedPerson, today: Date, passwordHash: string): Prisma.UserCreateInput => ({
  ...p,
  passwordHash,
  acceptedTermsAt: today,
});

/**
 * Remplit la base avec la démonstration des maquettes. Efface d'abord toutes les données :
 * réservé au développement et aux tests.
 */
export async function seedDatabase(prisma: PrismaClient, today = new Date()) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed refusé en production : il efface toutes les données.');
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await truncateAll(prisma);

  await prisma.$transaction(
    async (tx) => {
      // ── Comptes ────────────────────────────────────────────────────────────────
      const mainOwner = await tx.user.create({ data: user(owners.main, today, passwordHash) });
      const cfvOwner = await tx.user.create({ data: user(owners.cfv, today, passwordHash) });
      const sophieUser = await tx.user.create({ data: user(tenants.sophie, today, passwordHash) });
      const lucasUser = await tx.user.create({ data: user(tenants.lucas, today, passwordHash) });

      // ── Sociétés, sites, box ───────────────────────────────────────────────────
      const created: Record<
        string,
        { companyId: string; siteId: string; units: Map<string, string> }
      > = {};
      for (const c of companies) {
        const company = await tx.company.create({
          // Sociétés de démonstration : prise en main déjà faite.
          data: { name: c.name, inboundEmail: c.inboundEmail, onboardedAt: new Date() },
        });
        const site = await tx.site.create({
          data: {
            companyId: company.id,
            name: c.site.name,
            address: c.site.address,
            publicSlug: c.site.publicSlug,
            isPublic: true,
          },
        });
        const units = new Map<string, string>();
        for (const [i, u] of c.site.units.entries()) {
          const unit = await tx.unit.create({
            data: {
              siteId: site.id,
              reference: u.reference,
              monthlyRentCents: u.monthlyRentCents,
              depositCents: u.monthlyRentCents,
              areaM2: u.areaM2,
              planX: i % 7,
              planY: Math.floor(i / 7),
            },
          });
          units.set(u.reference, unit.id);
        }
        created[c.key] = { companyId: company.id, siteId: site.id, units };
      }
      const abc = created.abc!;
      const cfv = created.cfv!;

      // Mêmes personnes, rôles différents selon la société (modèle de données).
      await tx.membership.createMany({
        data: [
          { userId: mainOwner.id, companyId: abc.companyId, role: 'OWNER' },
          { userId: mainOwner.id, companyId: cfv.companyId, role: 'PARTNER' },
          { userId: cfvOwner.id, companyId: cfv.companyId, role: 'OWNER' },
        ],
      });

      // ── Baux et échéances ──────────────────────────────────────────────────────
      async function activeLease(opts: {
        companyId: string;
        unitId: string;
        reference: string;
        tenant: SeedPerson;
        userId?: string;
        monthsAgo: number;
        unpaidFromMonth?: number; // décalage (négatif) du premier mois impayé
      }) {
        const unit = await tx.unit.update({
          where: { id: opts.unitId },
          data: { status: 'OCCUPIED' },
        });
        const tenant = await tx.tenant.create({
          data: { companyId: opts.companyId, userId: opts.userId ?? null, ...opts.tenant },
        });
        const start = monthStart(today, -opts.monthsAgo);
        const lease = await tx.lease.create({
          data: {
            unitId: unit.id,
            tenantId: tenant.id,
            startDate: start,
            monthlyRentCents: unit.monthlyRentCents,
            depositCents: unit.depositCents,
            paymentDay: PAYMENT_DAY,
            paymentReference: `LBX-${opts.reference}`,
            status: 'ACTIVE',
            signedAt: start,
          },
        });
        await tx.payment.create({
          data: {
            leaseId: lease.id,
            kind: 'DEPOSIT',
            amountDueCents: unit.depositCents,
            amountPaidCents: unit.depositCents,
            dueDate: start,
            paidAt: start,
            method: 'CHECK',
            status: 'PAID',
          },
        });
        for (let offset = -opts.monthsAgo; offset <= 0; offset++) {
          const period = monthStart(today, offset);
          const dueDate = dayOf(period, PAYMENT_DAY);
          const unpaid = opts.unpaidFromMonth !== undefined && offset >= opts.unpaidFromMonth;
          const payment = await tx.payment.create({
            data: {
              leaseId: lease.id,
              kind: 'RENT',
              period,
              amountDueCents: unit.monthlyRentCents,
              dueDate,
              ...(unpaid
                ? { status: unpaidStatus(dueDate, today) }
                : {
                    status: 'PAID',
                    amountPaidCents: unit.monthlyRentCents,
                    paidAt: dayOf(period, PAYMENT_DAY - 1),
                    method: 'TRANSFER',
                  }),
            },
          });
          if (unpaid) {
            for (const reminder of remindersDue(dueDate, today)) {
              await tx.reminder.create({ data: { paymentId: payment.id, ...reminder } });
            }
          }
        }
      }

      // Sophie Bernard, box A07 à 85 €, toujours à jour [doc].
      await activeLease({
        companyId: abc.companyId,
        unitId: abc.units.get('A07')!,
        reference: 'A07',
        tenant: tenants.sophie,
        userId: sophieUser.id,
        monthsAgo: 6,
      });

      // Thomas Leroy, relancé pour un loyer en retard [doc] ; box A03 [figma]. Le mois dernier est
      // impayé (LATE, avec ses relances) ; le mois en cours suit la date du jour.
      await activeLease({
        companyId: abc.companyId,
        unitId: abc.units.get('A03')!,
        reference: 'A03',
        tenant: tenants.thomas,
        monthsAgo: 4,
        unpaidFromMonth: -1,
      });

      // ── Emails rangés d'ABCSCI [figma] ─────────────────────────────────────────
      for (const e of demoEmails) {
        const person = e.from === 'thomas' || e.from === 'sophie' ? tenants[e.from] : null;
        const tenant = person
          ? await tx.tenant.findFirstOrThrow({
              where: { companyId: abc.companyId, email: person.email },
              select: { id: true, leases: { select: { unitId: true } } },
            })
          : null;
        const at = new Date(today.getTime() - e.daysAgo * 24 * 60 * 60 * 1000 + 9 * 60 * 60 * 1000);
        await tx.emailMessage.create({
          data: {
            companyId: abc.companyId,
            tenantId: tenant?.id ?? null,
            unitId: tenant?.leases[0]?.unitId ?? null,
            direction: 'IN',
            fromAddress: person?.email ?? e.from,
            toAddress: companies[0].inboundEmail,
            subject: e.subject,
            bodyText: e.text,
            receivedAt: at,
          },
        });
      }

      // ── Demande en attente : Lucas Moreau sur le box B18 [doc] ──────────────────
      const lucas = await tx.tenant.create({
        data: { companyId: cfv.companyId, userId: lucasUser.id, ...tenants.lucas },
      });
      const b18 = cfv.units.get('B18')!;
      await tx.application.create({
        data: {
          unitId: b18,
          tenantId: lucas.id,
          mode: 'REQUEST',
          status: 'PENDING',
          message: 'Bonjour, je cherche un box pour stocker du matériel de bricolage.', // [figma]
          createdAt: new Date(today.getTime() - 24 * 60 * 60 * 1000),
        },
      });
      await tx.unit.update({ where: { id: b18 }, data: { status: 'PENDING' } });

      // ── Visite à confirmer : Box Saint-Michel, demain à 10 h (heure de Paris en hiver) ──
      await tx.siteVisitSettings.create({
        data: {
          siteId: cfv.siteId,
          isEnabled: true,
          weekdays: [1, 2, 3, 4, 5, 6], // [figma]
          timeRanges: [
            { start: '09:00', end: '12:00' },
            { start: '14:00', end: '18:00' },
          ], // [figma]
          requiresConfirmation: true,
        },
      });
      const visitStart = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1, 9),
      );
      await tx.visit.create({
        data: {
          siteId: cfv.siteId,
          unitId: b18,
          visitorId: lucasUser.id,
          startsAt: visitStart,
          endsAt: new Date(visitStart.getTime() + 20 * 60 * 1000),
          status: 'TO_CONFIRM',
        },
      });
    },
    { timeout: 60_000 },
  );
}

// Lancement direct : `npm run db:seed` (prisma db seed → node src/seed/seed.ts).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const prisma = new PrismaClient();
  try {
    await seedDatabase(prisma);
    console.log('Base de démonstration prête.');
  } finally {
    await prisma.$disconnect();
  }
}
