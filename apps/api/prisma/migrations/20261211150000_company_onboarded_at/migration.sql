-- Prise en main (W7) : date à laquelle le propriétaire l'a terminée.
ALTER TABLE "Company" ADD COLUMN "onboardedAt" TIMESTAMP(3);

-- Les sociétés déjà créées n'ont pas à la refaire.
UPDATE "Company" SET "onboardedAt" = "createdAt";
