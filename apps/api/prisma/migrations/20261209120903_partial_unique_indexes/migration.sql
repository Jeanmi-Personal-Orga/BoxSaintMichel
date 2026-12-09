-- Index uniques partiels : Prisma 6 ne sait pas les décrire dans schema.prisma,
-- ils sont donc écrits à la main ici. Prisma les ignore ensuite (pas de suppression, pas d'écart signalé).
-- L'API vérifie aussi ces règles pour renvoyer un message clair (A5, P1).

-- Règle 1 : un box n'a qu'un seul bail actif à la fois.
CREATE UNIQUE INDEX "Lease_unitId_active_key" ON "Lease"("unitId") WHERE "status" = 'ACTIVE';

-- Un seul dépôt de garantie par bail. L'index (leaseId, kind, period) ne suffit pas :
-- period est vide pour un dépôt, et PostgreSQL considère deux valeurs vides comme différentes.
CREATE UNIQUE INDEX "Payment_leaseId_deposit_key" ON "Payment"("leaseId") WHERE "kind" = 'DEPOSIT';
