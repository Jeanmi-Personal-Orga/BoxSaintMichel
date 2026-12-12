-- Code d'accès envoyé par email au locataire (W14).
ALTER TABLE "Lease" ADD COLUMN "accessCodeSentAt" TIMESTAMP(3);
