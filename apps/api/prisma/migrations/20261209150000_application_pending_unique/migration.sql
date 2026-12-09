-- Index unique partiel écrit à la main (Prisma 6 ne sait pas le décrire, et l'ignore ensuite).
-- Un box n'a qu'une seule demande en attente à la fois : la demande le passe en attente (A4).
CREATE UNIQUE INDEX "Application_unitId_pending_key" ON "Application"("unitId") WHERE "status" = 'PENDING';
