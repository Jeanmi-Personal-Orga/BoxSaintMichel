-- Échéance de la demande, gardée en base (W15) : 7 jours après l'envoi, repoussée par une pièce redemandée.
ALTER TABLE "Application" ADD COLUMN "expiresAt" TIMESTAMP(3);

UPDATE "Application" SET "expiresAt" = "createdAt" + INTERVAL '7 days';

-- Demandes en cours avec une pièce redemandée : pas avant le délai laissé au candidat.
UPDATE "Application" AS a
SET "expiresAt" = r."dueAt"
FROM (
  SELECT "applicationId", MAX("dueAt") AS "dueAt"
  FROM "DocumentRequest"
  WHERE "status" = 'OPEN'
  GROUP BY "applicationId"
) AS r
WHERE r."applicationId" = a."id" AND r."dueAt" > a."expiresAt";

ALTER TABLE "Application"
  ALTER COLUMN "expiresAt" SET NOT NULL,
  ALTER COLUMN "expiresAt" SET DEFAULT (CURRENT_TIMESTAMP + '7 days'::interval);

CREATE INDEX "Application_status_expiresAt_idx" ON "Application"("status", "expiresAt");
