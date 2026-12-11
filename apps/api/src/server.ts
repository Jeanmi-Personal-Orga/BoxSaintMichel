import { PrismaClient } from '@prisma/client';
import { buildApp } from './app.ts';
import { expireDocumentRequests } from './applications/documents.ts';
import { expireApplications } from './applications/lifecycle.ts';
import { config } from './config.ts';
import { createSmtpMailer } from './emails/mailer.ts';
import { purgeExpiredDocuments } from './files/documents.ts';
import { createDiskStorage } from './files/storage.ts';
import { startDailyJobs } from './jobs/scheduler.ts';
import { endDueLeases } from './leases/lifecycle.ts';
import { createMonthlyPayments } from './payments/monthly.ts';
import { sendDueReminders } from './payments/reminders.ts';
import { markLatePayments } from './payments/status.ts';
import { markPastVisits, sendVisitReminders } from './visits/jobs.ts';

const prisma = new PrismaClient();
const storage = createDiskStorage(config.filesDir);
const mailer = createSmtpMailer();
const app = buildApp({ prisma, storage, mailer });

const stopJobs = startDailyJobs(
  [
    { name: 'expiration des demandes', hour: 3, run: () => expireApplications(prisma) },
    {
      name: 'expiration des pièces redemandées',
      hour: 3,
      run: () => expireDocumentRequests(prisma),
    },
    { name: 'fin des baux', hour: 3, run: () => endDueLeases(prisma) },
    { name: 'visites passées', hour: 1, run: () => markPastVisits(prisma) },
    { name: 'rappel des visites', hour: 18, run: () => sendVisitReminders(prisma, mailer) },
    { name: 'nettoyage RGPD', hour: 4, run: () => purgeExpiredDocuments(prisma, storage) },
    // Spécification : le 1er du mois à 6 h. Lancée chaque jour, elle rattrape un 1er manqué
    // (API arrêtée) et ne crée rien quand les échéances du mois existent déjà.
    { name: 'création des échéances', hour: 6, run: () => createMonthlyPayments(prisma) },
    { name: 'passage en retard', hour: 7, run: () => markLatePayments(prisma) },
    { name: 'relances', hour: 9, run: () => sendDueReminders(prisma, mailer) },
  ],
  app.log,
);

const shutdown = async () => {
  stopJobs();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: config.host });
