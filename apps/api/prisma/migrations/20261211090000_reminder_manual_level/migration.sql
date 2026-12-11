-- Relances manuelles (niveau 0) : plusieurs par échéance. Les relances automatiques (niveaux
-- 1 à 3) restent uniques par échéance, par un index partiel écrit à la main (Prisma 6 ne sait
-- pas le décrire ; il l'ignore ensuite, voir partial_unique_indexes).
DROP INDEX "Reminder_paymentId_level_key";

CREATE INDEX "Reminder_paymentId_idx" ON "Reminder"("paymentId");

CREATE UNIQUE INDEX "Reminder_paymentId_auto_level_key" ON "Reminder"("paymentId", "level") WHERE "level" > 0;
