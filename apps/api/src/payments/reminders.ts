import type { Prisma, PrismaClient } from '@prisma/client';
import { parisToday } from '../dates.ts';
import type { Mailer } from '../emails/mailer.ts';
import { reminderEmail } from '../emails/reminders.ts';
import { isUniqueViolation } from '../errors.ts';
import { sendToTenant } from '../emails/store.ts';

const DAY = 24 * 60 * 60 * 1000;

/** Relances automatiques : niveau 1 à 5 jours de retard, 2 à 15 jours, 3 à 30 jours. */
export const REMINDER_DAYS = { 1: 5, 2: 15, 3: 30 } as const;
/** Niveau des relances manuelles : elles peuvent se répéter, contrairement aux automatiques. */
export const MANUAL_LEVEL = 0;

/** Jours de retard, comptés depuis la date d'échéance (colonnes `@db.Date`, minuit UTC). */
export const daysLate = (dueDate: Date, today: Date) =>
  Math.round((today.getTime() - dueDate.getTime()) / DAY);

/** Texte de relance qui correspond au retard : 0 si moins de 5 jours. */
export function reminderLevel(days: number): 0 | 1 | 2 | 3 {
  if (days >= REMINDER_DAYS[3]) return 3;
  if (days >= REMINDER_DAYS[2]) return 2;
  if (days >= REMINDER_DAYS[1]) return 1;
  return 0;
}

/**
 * Niveau automatique à envoyer aujourd'hui, ou null. Seul le plus haut niveau atteint part : après
 * une interruption de la tâche, un locataire à 20 jours de retard reçoit la relance 2, pas la 1
 * puis la 2 le même jour. Un niveau déjà envoyé, ou dépassé, ne repart jamais.
 */
export function dueReminderLevel(days: number, sentLevels: number[]): 1 | 2 | 3 | null {
  const level = reminderLevel(days);
  if (level === 0) return null;
  const highestSent = Math.max(0, ...sentLevels.filter((l) => l > MANUAL_LEVEL));
  return level > highestSent ? level : null;
}

export const reminderSelect = {
  id: true,
  kind: true,
  period: true,
  dueDate: true,
  amountDueCents: true,
  amountPaidCents: true,
  reminders: { select: { level: true, sentAt: true } },
  leaseId: true,
  lease: {
    select: {
      paymentReference: true,
      tenant: { select: { firstName: true, email: true } },
      unit: {
        select: {
          reference: true,
          site: {
            select: {
              company: {
                select: {
                  id: true,
                  name: true,
                  address: true,
                  inboundEmail: true,
                  memberships: {
                    where: { role: 'OWNER' },
                    select: { user: { select: { email: true } } },
                    orderBy: { createdAt: 'asc' },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentSelect;
type ReminderPayment = Prisma.PaymentGetPayload<{ select: typeof reminderSelect }>;

/** Email de relance d'une échéance, au texte du niveau donné. */
export function buildReminder(payment: ReminderPayment, level: 1 | 2 | 3) {
  const { company } = payment.lease.unit.site;
  // Coordonnées de la société : son adresse email Loumybox, sinon celle du premier propriétaire.
  const email = company.inboundEmail ?? company.memberships[0]?.user.email ?? '';
  return reminderEmail({
    to: payment.lease.tenant.email,
    level,
    tenantFirstName: payment.lease.tenant.firstName,
    company: { name: company.name, email, address: company.address },
    unitReference: payment.lease.unit.reference,
    paymentReference: payment.lease.paymentReference,
    payment: {
      kind: payment.kind,
      period: payment.period,
      dueDate: payment.dueDate,
      remainingCents: payment.amountDueCents - payment.amountPaidCents,
    },
  });
}

/**
 * Envoie une relance et l'enregistre. La ligne est écrite avant l'envoi : l'index unique des
 * niveaux automatiques empêche un second envoi du même niveau, même si deux tâches tournent en
 * même temps. Si l'envoi échoue, la ligne est retirée pour que la relance reparte plus tard.
 * Renvoie false si ce niveau était déjà parti.
 */
export async function sendReminder(
  prisma: PrismaClient,
  mailer: Mailer,
  payment: ReminderPayment,
  level: 0 | 1 | 2 | 3,
  textLevel: 1 | 2 | 3 = level === 0 ? 1 : level,
) {
  let reminder: { id: string };
  try {
    reminder = await prisma.reminder.create({
      data: { paymentId: payment.id, level },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
  try {
    // Rangée dans les emails de la société (W12) une fois partie.
    await sendToTenant(prisma, mailer, buildReminder(payment, textLevel), {
      companyId: payment.lease.unit.site.company.id,
      leaseId: payment.leaseId,
    });
  } catch (error) {
    await prisma.reminder.delete({ where: { id: reminder.id } });
    throw error;
  }
  return true;
}

/**
 * Tâche planifiée « relances » (chaque jour, 9 h) : pour chaque échéance en retard depuis au
 * moins 5 jours, la relance du niveau atteint si elle n'est pas déjà partie. Loumybox s'arrête au
 * niveau 3. Les échecs d'envoi sont comptés et font échouer la tâche, qui est relancée la minute
 * suivante sans renvoyer les relances déjà parties.
 */
export async function sendDueReminders(prisma: PrismaClient, mailer: Mailer, now = new Date()) {
  const today = parisToday(now);
  const payments = await prisma.payment.findMany({
    where: {
      status: 'LATE',
      dueDate: { lte: new Date(today.getTime() - REMINDER_DAYS[1] * DAY) },
    },
    select: reminderSelect,
    orderBy: { dueDate: 'asc' },
  });
  let sent = 0;
  const failures: unknown[] = [];
  for (const payment of payments) {
    const level = dueReminderLevel(
      daysLate(payment.dueDate, today),
      payment.reminders.map((r) => r.level),
    );
    if (!level) continue;
    try {
      if (await sendReminder(prisma, mailer, payment, level)) sent += 1;
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(
      failures,
      `${failures.length} relance(s) non envoyée(s) ; ${sent} envoyée(s).`,
    );
  }
  return { sent };
}
