import { fileURLToPath } from 'node:url';
import { type Prisma, PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { applicationExpiresAt } from '../applications/lifecycle.ts';
import { hashPassword } from '../auth/passwords.ts';
import { config } from '../config.ts';
import { encrypt, encryptBuffer } from '../crypto.ts';
import { drawFooter, drawRows, newPdf } from '../files/pdf.ts';
import { createDiskStorage, newFileKey } from '../files/storage.ts';
import {
  acceptedApplication,
  cfvPartners,
  companies,
  dayOf,
  demoEmails,
  DEMO_PASSWORD,
  leases,
  monthStart,
  owners,
  remindersDue,
  type SeedLease,
  type SeedPerson,
  tenants,
  unpaidStatus,
  visits,
} from './data.ts';

/** Échéance du loyer : le 5 [figma] ; le 15 pour un paiement attendu (chèque ou virement annoncé). */
const PAYMENT_DAY = 5;
const AWAITED_PAYMENT_DAY = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Photo de démonstration d'un site (W19) : une illustration aux couleurs de la charte (une rangée
 * de portes de box sous un ciel clair), en attendant les vraies photos des propriétaires. Sans
 * texte : le conteneur de l'API n'a pas de police pour le dessiner.
 */
async function demoSitePhoto() {
  const doors = Array.from({ length: 9 }, (_, i) => {
    const x = 150 + i * 185;
    return `<rect x="${x}" y="230" width="150" height="250" rx="6" fill="#E8DCCB"/>
      <rect x="${x}" y="230" width="150" height="250" rx="6" fill="none" stroke="#0F1B2D" stroke-opacity=".12" stroke-width="3"/>
      ${Array.from({ length: 7 }, (_, j) => `<line x1="${x + 12}" x2="${x + 138}" y1="${262 + j * 30}" y2="${262 + j * 30}" stroke="#0F1B2D" stroke-opacity=".08" stroke-width="3"/>`).join('')}
`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="574">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#DCE6EA"/><stop offset="1" stop-color="#F6F3EE"/></linearGradient></defs>
    <rect width="1920" height="574" fill="url(#sky)"/>
    <rect x="110" y="150" width="1700" height="360" fill="#FFFFFF"/>
    <rect x="90" y="130" width="1740" height="34" fill="#1F5F6B"/>
    ${doors}
    <rect y="510" width="1920" height="64" fill="#C9CED4"/>
  </svg>`;
  const photo = await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
  const photoKey = newFileKey();
  await createDiskStorage(config.filesDir).put(photoKey, photo);
  return photoKey;
}

/**
 * Pièce jointe d'un email de démonstration (W18) : une attestation fictive, rangée chiffrée comme
 * celles reçues par le webhook.
 */
async function demoAttachment(fileName: string, from: string) {
  const { doc, done } = newPdf({ Title: 'Attestation d’assurance 2027', Author: from });
  doc.font('title').fontSize(24).text('Attestation d’assurance');
  doc.moveDown();
  drawRows(doc, [
    ['Assureur', 'Mutuelle fictive de démonstration'],
    ['Assurée', 'Sophie Bernard'],
    ['Bien garanti', 'Box A07, Les Box du Moulin, 12 rue du Moulin'],
    ['Garanties', 'Incendie, dégâts des eaux, vol'],
    ['Validité', 'Du 1er janvier au 31 décembre 2027'],
  ]);
  drawFooter(doc, 'Document fictif, produit pour la démonstration de Loumybox.');
  doc.end();
  const pdf = await done;
  const fileKey = newFileKey();
  await createDiskStorage(config.filesDir).put(fileKey, encryptBuffer(pdf));
  return {
    type: 'OTHER' as const,
    fileKey,
    fileName,
    mimeType: 'application/pdf',
    sizeBytes: pdf.length,
    isEncrypted: true,
  };
}

/** Heure de Paris (« 10:30 ») d'un jour donné, en UTC : +1 h en hiver, +2 h en été. */
function parisTime(day: Date, time: string) {
  const [h, m] = time.split(':').map(Number);
  const guess = new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h!, m!),
  );
  const parisHour = Number(
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', hour12: false })
      .formatToParts(guess)
      .find((p) => p.type === 'hour')!.value,
  );
  return new Date(guess.getTime() - (parisHour - h!) * 60 * 60 * 1000);
}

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
      const partners = [];
      for (const p of cfvPartners) {
        partners.push(await tx.user.create({ data: user(p, today, passwordHash) }));
      }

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
            rentalMode: c.site.rentalMode,
            publicSlug: c.site.publicSlug,
            isPublic: true,
            ...c.site.access,
            amenities: [...c.site.amenities],
            photoKey: await demoSitePhoto(),
            // Le Moulin attend l'attestation d'assurance de ses locataires [figma] (W17).
            ...(c.key === 'abc'
              ? { documentRequirements: { create: { type: 'INSURANCE_CERTIFICATE' as const } } }
              : {}),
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
              planX: i % 8,
              planY: Math.floor(i / 8),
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
          ...partners.map((p) => ({
            userId: p.id,
            companyId: cfv.companyId,
            role: 'PARTNER' as const,
          })),
        ],
      });

      // ── Baux et échéances ──────────────────────────────────────────────────────
      const users: Record<string, string> = {
        [tenants.sophie.email]: sophieUser.id,
      };
      async function activeLease(l: SeedLease) {
        const site = created[l.company]!;
        const unit = await tx.unit.update({
          where: { id: site.units.get(l.unit)! },
          data: {
            status: 'OCCUPIED',
            ...(l.accessCode ? { accessCodeEncrypted: encrypt(l.accessCode) } : {}),
          },
        });
        const tenant = await tx.tenant.create({
          data: { companyId: site.companyId, userId: users[l.tenant.email] ?? null, ...l.tenant },
        });
        const start = monthStart(today, -l.since);
        const paymentDay = l.month === 'awaiting' ? AWAITED_PAYMENT_DAY : PAYMENT_DAY;
        const method = l.tenant.paymentPreference;
        const lease = await tx.lease.create({
          data: {
            unitId: unit.id,
            tenantId: tenant.id,
            startDate: start,
            monthlyRentCents: unit.monthlyRentCents,
            depositCents: unit.depositCents,
            paymentDay,
            paymentReference: `LBX-${l.unit}`,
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
            method: method === 'DIRECT_DEBIT' ? 'CHECK' : method,
            status: 'PAID',
          },
        });
        const rents = [];
        for (let offset = -l.since; offset <= 0; offset++) {
          const period = monthStart(today, offset);
          const dueDate = dayOf(period, paymentDay);
          const paidAt = dayOf(period, paymentDay - 1);
          // Loyer du mois en cours : en retard ou attendu selon la maquette ; sinon payé la veille
          // de l'échéance, s'il est déjà passé.
          const unpaid = (offset === 0 && l.month !== undefined) || paidAt > today;
          rents.push({
            leaseId: lease.id,
            kind: 'RENT' as const,
            period,
            amountDueCents: unit.monthlyRentCents,
            dueDate,
            ...(unpaid
              ? { status: unpaidStatus(dueDate, today) }
              : {
                  status: 'PAID' as const,
                  amountPaidCents: unit.monthlyRentCents,
                  paidAt,
                  method,
                }),
          });
        }
        await tx.payment.createMany({ data: rents });
        if (l.month === 'late') {
          const late = await tx.payment.findFirstOrThrow({
            where: { leaseId: lease.id, period: monthStart(today) },
          });
          for (const reminder of remindersDue(late.dueDate, today)) {
            await tx.reminder.create({ data: { paymentId: late.id, ...reminder } });
          }
        }
      }

      // Les 29 baux en cours des maquettes (data.ts).
      for (const l of leases) await activeLease(l);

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
        const attachment =
          'attachment' in e && e.attachment
            ? await demoAttachment(e.attachment, person?.email ?? e.from)
            : null;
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
            ...(attachment
              ? {
                  attachments: {
                    create: {
                      ...attachment,
                      companyId: abc.companyId,
                      siteId: abc.siteId,
                      unitId: tenant?.leases[0]?.unitId ?? null,
                      tenantId: tenant?.id ?? null,
                      createdAt: at,
                    },
                  },
                }
              : {}),
          },
        });
      }

      // ── Demande en attente : Lucas Moreau sur le box B18 [doc] ──────────────────
      const lucas = await tx.tenant.create({
        data: {
          companyId: cfv.companyId,
          userId: lucasUser.id,
          ...tenants.lucas,
          phone: '06 48 22 91 05', // [figma]
          paymentPreference: 'CHECK', // [figma]
        },
      });
      const b18 = cfv.units.get('B18')!;
      await tx.application.create({
        data: {
          unitId: b18,
          tenantId: lucas.id,
          mode: 'REQUEST',
          status: 'PENDING',
          message: 'Bonjour, je cherche un box pour stocker du matériel de bricolage.',
          desiredStartDate: monthStart(today, 1), // [figma] « 1er janvier 2027 »
          createdAt: new Date(today.getTime() - 2 * DAY_MS), // [figma] « il y a 2 jours »
          expiresAt: applicationExpiresAt(new Date(today.getTime() - 2 * DAY_MS)),
        },
      });
      await tx.unit.update({ where: { id: b18 }, data: { status: 'PENDING' } });

      // ── Réglages des visites de Box Saint-Michel ───────────────────────────────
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

      // ── Demande acceptée, bail à signer : box B19 [complété] ───────────────────
      const yanis = await tx.tenant.create({
        data: { companyId: cfv.companyId, ...acceptedApplication.tenant },
      });
      const b19 = await tx.unit.update({
        where: { id: cfv.units.get(acceptedApplication.unit)! },
        data: { status: 'PENDING' },
      });
      await tx.application.create({
        data: {
          unitId: b19.id,
          tenantId: yanis.id,
          mode: 'REQUEST',
          status: 'ACCEPTED',
          desiredStartDate: monthStart(today, 1),
          decidedById: cfvOwner.id,
          decidedAt: new Date(today.getTime() - DAY_MS),
          createdAt: new Date(today.getTime() - 5 * DAY_MS),
          expiresAt: applicationExpiresAt(new Date(today.getTime() - 5 * DAY_MS)),
        },
      });
      await tx.lease.create({
        data: {
          unitId: b19.id,
          tenantId: yanis.id,
          startDate: monthStart(today, 1),
          monthlyRentCents: b19.monthlyRentCents,
          depositCents: b19.depositCents,
          paymentDay: PAYMENT_DAY,
          paymentReference: `LBX-${acceptedApplication.unit}`,
        },
      });

      // ── Visites de Saint-Michel (tableau de bord) [figma] ──────────────────────
      for (const v of visits) {
        const visitor = await tx.user.create({ data: user(v.visitor, today, passwordHash) });
        const startsAt = parisTime(new Date(today.getTime() + v.inDays * DAY_MS), v.time);
        await tx.visit.create({
          data: {
            siteId: cfv.siteId,
            unitId: v.unit ? cfv.units.get(v.unit)! : null,
            visitorId: visitor.id,
            startsAt,
            endsAt: new Date(startsAt.getTime() + 20 * 60 * 1000),
            status: v.status,
          },
        });
      }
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
