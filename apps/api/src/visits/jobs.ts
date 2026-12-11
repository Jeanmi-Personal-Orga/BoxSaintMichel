import type { PrismaClient } from '@prisma/client';
import { config } from '../config.ts';
import { addDays, parisClock, parisDateTime } from '../dates.ts';
import type { Mailer } from '../emails/mailer.ts';
import { visitReminderEmail } from '../emails/visits.ts';

/** Tâche planifiée (chaque jour, 18 h) : rappel aux visiteurs des visites confirmées du lendemain. */
export async function sendVisitReminders(prisma: PrismaClient, mailer: Mailer, now = new Date()) {
  const tomorrow = addDays(parisClock(now).day, 1);
  const visits = await prisma.visit.findMany({
    where: {
      status: 'CONFIRMED',
      reminderSentAt: null,
      startsAt: {
        gte: parisDateTime(tomorrow, '00:00'),
        lt: parisDateTime(addDays(tomorrow, 1), '00:00'),
      },
    },
    select: {
      id: true,
      startsAt: true,
      visitor: { select: { email: true } },
      site: {
        select: {
          name: true,
          address: true,
          company: { select: { name: true } },
          visitSettings: { select: { visitorInstructions: true } },
        },
      },
    },
  });
  let sent = 0;
  for (const visit of visits) {
    await mailer.send(
      visitReminderEmail({
        to: visit.visitor.email,
        companyName: visit.site.company.name,
        startsAt: visit.startsAt,
        siteName: visit.site.name,
        address: visit.site.address,
        instructions: visit.site.visitSettings?.visitorInstructions ?? null,
        link: `${config.webUrl}/espace`,
      }),
    );
    await prisma.visit.update({ where: { id: visit.id }, data: { reminderSentAt: new Date() } });
    sent++;
  }
  return sent;
}

/** Tâche planifiée : les visites terminées passent en PAST. */
export async function markPastVisits(prisma: PrismaClient, now = new Date()) {
  const { count } = await prisma.visit.updateMany({
    where: { status: { in: ['TO_CONFIRM', 'CONFIRMED', 'RESCHEDULED'] }, endsAt: { lte: now } },
    data: { status: 'PAST' },
  });
  return count;
}
