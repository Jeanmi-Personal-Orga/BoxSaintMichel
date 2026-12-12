# Loumybox — Modèle de données

## Vue d'ensemble

La société est le pivot du modèle : un utilisateur y accède par un rôle, et tout ce qu'elle possède en découle, du site jusqu'à la relance d'impayé.

&#91;embedded content: modèle de données · 14 tables, dont AuditLog non dessinée\]

Chaque flèche va du « un » vers le « plusieurs » : une société a plusieurs sites, un site plusieurs box, un box plusieurs baux successifs. Le trait pointillé relie un locataire à son compte de connexion, s'il utilise le portail. Les documents peuvent être rattachés à une société, un site, un box, un bail ou un locataire.

## Entités et champs

Dix-huit tables couvrent la V1 box : les quatorze ci-dessous, et quatre ajoutées avec les maquettes (visites et documents, plus bas). Noms en anglais dans le code, montants en centimes, dates en UTC ; chaque table a aussi `id` (UUID), `createdAt` et `updatedAt`, non répétés ci-dessous.

**Comptes et sociétés**

| Table | Rôle | Champs principaux |
| --- | --- | --- |
| `User` | Compte de connexion (propriétaire, associé, locataire) | `email` (unique), `passwordHash`, `firstName`, `lastName`, `phone`, `isPlatformAdmin` |
| `Company` | Société (SCI) qui porte les baux et encaisse les loyers | `name`, `legalForm`, `siret`, `address`, `ibanEncrypted`, `bic`, `inboundEmail` (ex. `abcsci@loumybox.fr`), `logoKey` |
| `Membership` | Lien entre un utilisateur et une société | `userId`, `companyId`, `role` (OWNER, MANAGER, PARTNER) |
| `Invitation` | Invitation par email à rejoindre une société | `companyId`, `email`, `role`, `tokenHash`, `expiresAt` (7 jours), `acceptedAt` |

**Patrimoine**

| Table | Rôle | Champs principaux |
| --- | --- | --- |
| `Site` | Lieu regroupant des biens | `companyId`, `name`, `address`, `photoKey` (photo de la page publique, réencodée, W19), `rentalMode` (REQUEST ou DIRECT), `publicSlug`, `isPublic`, `description`, `accessDays` (EVERY_DAY, MON_SAT, MON_FRI ou vide), `accessOpensAt` et `accessClosesAt` (« HH:MM », vides pour 24h/24), `amenities` (équipements, W19) |
| `Unit` | Bien louable : un box en V1 | `siteId`, `reference` (ex. A07), `type` (BOX en V1), `areaM2`, `monthlyRentCents`, `depositCents`, `status`, `accessCodeEncrypted`, `planX`, `planY` (position sur le plan du site) |

**Location**

| Table | Rôle | Champs principaux |
| --- | --- | --- |
| `Tenant` | Fiche locataire, liée à une société | `companyId`, `userId` (compte portail, facultatif), `firstName`, `lastName`, `email`, `phone`, `address`, `ibanEncrypted`, `paymentPreference` |
| `Application` | Demande de réservation ou location directe | `unitId`, `tenantId`, `mode` (REQUEST ou DIRECT), `status`, `message`, `expiresAt` (7 jours après l'envoi, repoussée par une pièce redemandée), `decidedById`, `decidedAt` |
| `Lease` | Bail entre un box et un locataire | `unitId`, `tenantId`, `startDate`, `endDate` (facultatif), `monthlyRentCents`, `depositCents`, `paymentDay` (1 à 28), paymentReference (référence de virement unique, ex. LBX-A07), `status`, `signedAt`, `accessCodeSentAt` (code d'accès envoyé par email) |
| `Payment` | Échéance mensuelle d'un bail | `leaseId`, `period` (mois concerné), `kind` (RENT ou DEPOSIT), `amountDueCents`, `amountPaidCents`, `dueDate`, `paidAt`, `method`, `status`, `confirmedById`, `receiptDocumentId` |
| `Reminder` | Relance envoyée pour un impayé | `paymentId`, `level` (1, 2, 3), `channel` (EMAIL), `sentAt` |

**Documents et suivi**

| Table | Rôle | Champs principaux |
| --- | --- | --- |
| `Document` | Fichier stocké (bail, état des lieux, pièce d'identité, quittance, photo) | `companyId`, `siteId`, `unitId`, `leaseId`, `tenantId` (tous facultatifs sauf `companyId`), `type`, `fileKey`, `mimeType`, `sizeBytes`, `isEncrypted`, `uploadedById`, `deleteAfter`, `emailMessageId` et `fileName` (pièce jointe d'un email reçu, rangée avec lui) |
| `EmailMessage` | Email reçu sur l'adresse de la société, ou envoyé par la plateforme | `companyId`, `unitId`, `tenantId` (rattachement automatique), `direction` (IN ou OUT), `fromAddress`, `toAddress`, `subject`, `bodyText`, `receivedAt`, pièces jointes gardées (des `Document`), `droppedAttachments` (noms de celles qui ne l'ont pas été) |
| `AuditLog` | Trace des actions sensibles | `userId`, `companyId`, `action`, `entityType`, `entityId`, `at` |

**Visites et documents demandés (ajoutés avec les maquettes)**

| Table | Rôle | Champs principaux |
| --- | --- | --- |
| `SiteVisitSettings` | Réglages des visites d'un site | `siteId`, `isEnabled`, `weekdays`, `timeRanges` (plages horaires), `durationMinutes` (20 par défaut), `minNoticeHours` (délai minimum), `requiresConfirmation`, `visitorInstructions` |
| `SiteDocumentRequirement` | Documents demandés aux candidats d'un site | `siteId`, `type`, `isRequired` ; la pièce d'identité est toujours exigée, sans ligne |
| `Visit` | Visite demandée par un futur locataire | `siteId`, `unitId` (box d'intérêt, facultatif), `visitorId`, `startsAt`, `endsAt`, `proposedStartsAt` (autre créneau proposé), `status`, `message`, `decidedById`, `reminderSentAt` |
| `DocumentRequest` | Nouvelle pièce redemandée à un candidat | `applicationId`, `documentType`, `reason`, `message`, `dueAt` (7 jours), `status`, `requestedById`, `fulfilledDocumentId` |

**Champs ajoutés aux tables existantes**

| Table | Champs ajoutés |
| --- | --- |
| `User` | `acceptedTermsAt` (acceptation des conditions d'utilisation, pour tout compte) |
| `Tenant` | `isProfessional` (déclenche la demande de Kbis) |
| `Document` | `applicationId`, `reviewStatus` (PENDING, VALIDATED, REJECTED), `reviewedById`, `reviewedAt`, `validUntil` (date d'expiration de la pièce) ; nouveaux types BANK\_DETAILS, PROOF\_OF\_ADDRESS, INSURANCE\_CERTIFICATE, KBIS |
| `Lease` | `signatureMode` (SIMULATED, PAPER, ELECTRONIC) : PAPER pendant la bêta, ELECTRONIC en phase 3 |

## Rôles et droits

Les droits se décident société par société : une même personne peut être propriétaire d'ABCSCI et simple associée de CFVSCI. Le locataire, lui, n'a pas de rôle dans la société : il ne voit que ses propres baux, par son compte portail.

| Action | Propriétaire (OWNER) | Gestionnaire (MANAGER) | Associé (PARTNER) | Locataire |
| --- | --- | --- | --- | --- |
| Voir sites, box, locataires, paiements | Oui | Oui | Oui, en lecture | Ses baux uniquement |
| Créer ou modifier sites et box | Oui | Oui | Non | Non |
| Accepter ou refuser une demande | Oui | Oui | Non | Non |
| Créer un bail, confirmer un paiement, relancer | Oui | Oui | Non | Non |
| Voir un RIB ou une pièce d'identité | Oui | Oui | Non | Les siens |
| Télécharger documents et quittances | Oui | Oui | Oui | Les siens |
| Inviter ou retirer un membre | Oui | Non | Non | Non |
| Modifier la société (IBAN, adresse) ou la supprimer | Oui | Non | Non | Non |

- Une société a toujours au moins un propriétaire : le dernier ne peut pas être retiré.
- L'administrateur de la plateforme (`isPlatformAdmin`) gère les comptes, mais n'accède pas aux RIB ni aux pièces d'identité.
- Chaque consultation d'un RIB ou d'une pièce d'identité est inscrite dans `AuditLog`.

## Règles métier et statuts

Aucun statut ne se modifie à la main : chacun change à la suite d'une action précise, listée ci-dessous.

| Objet | Statuts | Ce qui fait changer le statut |
| --- | --- | --- |
| Box (`Unit.status`) | FREE, PENDING, OCCUPIED | PENDING dès qu'une demande est créée ou qu'un bail est en brouillon (de nouveau FREE si la demande est refusée, annulée ou expire) ; OCCUPIED quand le bail devient actif ; FREE à la fin du bail |
| Demande (`Application.status`) | PENDING, ACCEPTED, REJECTED, CANCELLED, EXPIRED | Décision du propriétaire ; EXPIRED sans décision à `expiresAt` : 7 jours, ou le délai d'une pièce redemandée s'il est plus tard |
| Bail (`Lease.status`) | DRAFT, ACTIVE, ENDED | ACTIVE à la signature et au premier paiement reçu ; ENDED à la date de fin ou au départ du locataire |
| Échéance (`Payment.status`) | PENDING, PARTIAL, PAID, LATE | PAID quand le montant dû est atteint ; LATE quand la date d'échéance est dépassée sans paiement complet |
| Préférence de paiement (`Tenant.paymentPreference`) | CHECK, CASH, TRANSFER, DIRECT\_DEBIT | Choisie par le locataire à l'inscription, modifiable par le propriétaire |

**Règles**

1. Un box n'a qu'un seul bail actif à la fois.
2. Le statut d'un box se déduit de ses demandes et de ses baux ; il n'est pas saisi à la main.
3. Le premier jour de chaque mois, une échéance RENT est créée pour chaque bail actif. Le dépôt de garantie est une échéance DEPOSIT créée à la signature.
4. Chèque, espèces et virement sont confirmés par le propriétaire ou le gestionnaire ; le prélèvement est confirmé automatiquement par le prestataire de paiement.
5. Une quittance n'est générée et envoyée que pour une échéance entièrement payée ; un paiement partiel donne un simple reçu.
6. Relances automatiques d'une échéance LATE (proposées, à valider) : niveau 1 à 5 jours de retard, niveau 2 à 15 jours, niveau 3 à 30 jours.
7. Un locataire peut avoir des baux dans plusieurs sociétés : une fiche `Tenant` par société, toutes rattachées au même compte `User`.
8. Les pièces d'identité reçues pour une demande refusée ou expirée sont supprimées automatiquement (`Document.deleteAfter`).

**Règles ajoutées avec les maquettes**

| Objet | Statuts | Ce qui fait changer le statut |
| --- | --- | --- |
| Visite (`Visit.status`) | TO\_CONFIRM, CONFIRMED, RESCHEDULED, CANCELLED, PAST | Confirmée par le propriétaire (ou d'office si le site ne demande pas de confirmation) ; RESCHEDULED quand il propose un autre créneau ; PAST après l'heure de fin |
| Pièce (`Document.reviewStatus`) | PENDING, VALIDATED, REJECTED | Validation ou refus par le propriétaire ; REJECTED crée une demande de nouvelle pièce |
| Nouvelle pièce (`DocumentRequest.status`) | OPEN, FULFILLED, EXPIRED | FULFILLED quand le candidat renvoie la pièce ; EXPIRED au bout de 7 jours, ce qui annule la demande de location |

9. Une demande ne peut être acceptée que si toutes ses pièces sont validées.
10. Une demande expire sans décision au bout de 7 jours ; l'app annonce au candidat une réponse sous 48 h. Une pièce redemandée repousse l'échéance jusqu'au délai laissé au candidat pour la renvoyer.
11. Conservation des pièces : 3 mois après la fin du bail ; 30 jours après une demande refusée, annulée ou expirée. Cette règle remplace la règle 8.
12. Pendant la bêta, le type BANK\_DETAILS (RIB) reste désactivé dans les réglages de site : aucune donnée bancaire n'est collectée.
13. Fichiers : 10 Mo au plus, photos compressées automatiquement ; une photo floue ou une pièce dont la date d'expiration est dépassée est refusée au dépôt.
14. Un locataire peut louer plusieurs box : un bail et une échéance par box ; ses pièces déjà validées sont reprises pour une nouvelle demande auprès de la même société.

## Schéma Prisma de départ

Ce schéma traduit les tables ci-dessus pour Prisma 6. Il a été vérifié avec le validateur officiel de Prisma et peut servir tel quel de point de départ à `apps/api/prisma/schema.prisma`.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum CompanyRole {
  OWNER
  MANAGER
  PARTNER
}

enum RentalMode {
  REQUEST
  DIRECT
}

enum UnitType {
  BOX
}

enum UnitStatus {
  FREE
  PENDING
  OCCUPIED
}

enum ApplicationStatus {
  PENDING
  ACCEPTED
  REJECTED
  CANCELLED
  EXPIRED
}

enum LeaseStatus {
  DRAFT
  ACTIVE
  ENDED
}

enum PaymentKind {
  RENT
  DEPOSIT
}

enum PaymentStatus {
  PENDING
  PARTIAL
  PAID
  LATE
}

enum PaymentMethod {
  CHECK
  CASH
  TRANSFER
  DIRECT_DEBIT
}

enum DocumentType {
  LEASE
  INVENTORY
  ID_DOCUMENT
  RECEIPT
  PHOTO
  OTHER
}

enum MessageDirection {
  IN
  OUT
}

model User {
  id              String       @id @default(uuid())
  email           String       @unique
  passwordHash    String
  firstName       String
  lastName        String
  phone           String?
  isPlatformAdmin Boolean      @default(false)
  memberships     Membership[]
  tenantProfiles  Tenant[]
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt
}

model Company {
  id            String         @id @default(uuid())
  name          String
  legalForm     String         @default("SCI")
  siret         String?
  address       String?
  ibanEncrypted String?
  bic           String?
  inboundEmail  String?        @unique
  logoKey       String?
  memberships   Membership[]
  invitations   Invitation[]
  sites         Site[]
  tenants       Tenant[]
  documents     Document[]
  emails        EmailMessage[]
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
}

model Membership {
  id        String      @id @default(uuid())
  user      User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  userId    String
  company   Company     @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId String
  role      CompanyRole
  createdAt DateTime    @default(now())
  updatedAt DateTime    @updatedAt

  @@unique([userId, companyId])
}

model Invitation {
  id         String      @id @default(uuid())
  company    Company     @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId  String
  email      String
  role       CompanyRole
  tokenHash  String      @unique
  expiresAt  DateTime
  acceptedAt DateTime?
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt
}

model Site {
  id          String     @id @default(uuid())
  company     Company    @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId   String
  name        String
  address     String
  photoKey    String?
  rentalMode  RentalMode @default(REQUEST)
  publicSlug  String     @unique
  isPublic    Boolean    @default(false)
  description String?
  units       Unit[]
  documents   Document[]
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
}

model Unit {
  id                  String         @id @default(uuid())
  site                Site           @relation(fields: [siteId], references: [id], onDelete: Cascade)
  siteId              String
  reference           String
  type                UnitType       @default(BOX)
  areaM2              Decimal?       @db.Decimal(6, 2)
  monthlyRentCents    Int
  depositCents        Int            @default(0)
  status              UnitStatus     @default(FREE)
  accessCodeEncrypted String?
  planX               Int?
  planY               Int?
  applications        Application[]
  leases              Lease[]
  documents           Document[]
  emails              EmailMessage[]
  createdAt           DateTime       @default(now())
  updatedAt           DateTime       @updatedAt

  @@unique([siteId, reference])
}

model Tenant {
  id                String         @id @default(uuid())
  company           Company        @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId         String
  user              User?          @relation(fields: [userId], references: [id], onDelete: SetNull)
  userId            String?
  firstName         String
  lastName          String
  email             String
  phone             String?
  address           String?
  ibanEncrypted     String?
  paymentPreference PaymentMethod  @default(TRANSFER)
  applications      Application[]
  leases            Lease[]
  documents         Document[]
  emails            EmailMessage[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt

  @@unique([companyId, email])
}

model Application {
  id          String            @id @default(uuid())
  unit        Unit              @relation(fields: [unitId], references: [id], onDelete: Cascade)
  unitId      String
  tenant      Tenant            @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  tenantId    String
  mode        RentalMode
  status      ApplicationStatus @default(PENDING)
  message     String?
  decidedById String?
  decidedAt   DateTime?
  createdAt   DateTime          @default(now())
  updatedAt   DateTime          @updatedAt
}

model Lease {
  id               String      @id @default(uuid())
  unit             Unit        @relation(fields: [unitId], references: [id], onDelete: Restrict)
  unitId           String
  tenant           Tenant      @relation(fields: [tenantId], references: [id], onDelete: Restrict)
  tenantId         String
  startDate        DateTime    @db.Date
  endDate          DateTime?   @db.Date
  monthlyRentCents Int
  depositCents     Int
  paymentDay       Int         @default(1)
  paymentReference String      @unique
  status           LeaseStatus @default(DRAFT)
  signedAt         DateTime?
  payments         Payment[]
  documents        Document[]
  createdAt        DateTime    @default(now())
  updatedAt        DateTime    @updatedAt
}

model Payment {
  id                String         @id @default(uuid())
  lease             Lease          @relation(fields: [leaseId], references: [id], onDelete: Restrict)
  leaseId           String
  kind              PaymentKind    @default(RENT)
  period            DateTime?      @db.Date
  amountDueCents    Int
  amountPaidCents   Int            @default(0)
  dueDate           DateTime       @db.Date
  paidAt            DateTime?
  method            PaymentMethod?
  status            PaymentStatus  @default(PENDING)
  confirmedById     String?
  receiptDocument   Document?      @relation("PaymentReceipt", fields: [receiptDocumentId], references: [id])
  receiptDocumentId String?        @unique
  reminders         Reminder[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt

  @@unique([leaseId, kind, period])
}

model Reminder {
  id        String   @id @default(uuid())
  payment   Payment  @relation(fields: [paymentId], references: [id], onDelete: Cascade)
  paymentId String
  level     Int
  channel   String   @default("EMAIL")
  sentAt    DateTime @default(now())
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Document {
  id             String       @id @default(uuid())
  company        Company      @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId      String
  site           Site?        @relation(fields: [siteId], references: [id], onDelete: SetNull)
  siteId         String?
  unit           Unit?        @relation(fields: [unitId], references: [id], onDelete: SetNull)
  unitId         String?
  lease          Lease?       @relation(fields: [leaseId], references: [id], onDelete: SetNull)
  leaseId        String?
  tenant         Tenant?      @relation(fields: [tenantId], references: [id], onDelete: SetNull)
  tenantId       String?
  type           DocumentType
  fileKey        String       @unique
  mimeType       String
  sizeBytes      Int
  isEncrypted    Boolean      @default(false)
  uploadedById   String?
  deleteAfter    DateTime?
  receiptPayment Payment?     @relation("PaymentReceipt")
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt
}

model EmailMessage {
  id          String           @id @default(uuid())
  company     Company          @relation(fields: [companyId], references: [id], onDelete: Cascade)
  companyId   String
  unit        Unit?            @relation(fields: [unitId], references: [id], onDelete: SetNull)
  unitId      String?
  tenant      Tenant?          @relation(fields: [tenantId], references: [id], onDelete: SetNull)
  tenantId    String?
  direction   MessageDirection
  fromAddress String
  toAddress   String
  subject     String
  bodyText    String
  receivedAt  DateTime         @default(now())
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt
}

model AuditLog {
  id         String   @id @default(uuid())
  userId     String?
  companyId  String?
  action     String
  entityType String
  entityId   String?
  at         DateTime @default(now())
}
```

**Complément de décembre 2026** : à ajouter au schéma ci-dessus. Le schéma complet, avec ces ajouts et les champs listés plus haut, passe le validateur officiel de Prisma.

```prisma
// Valeurs à ajouter à enum DocumentType : BANK_DETAILS, PROOF_OF_ADDRESS, INSURANCE_CERTIFICATE, KBIS

enum DocumentReviewStatus {
  PENDING
  VALIDATED
  REJECTED
}

enum DocumentRequestReason {
  ILLEGIBLE
  EXPIRED
  WRONG_DOCUMENT
  OTHER
}

enum DocumentRequestStatus {
  OPEN
  FULFILLED
  EXPIRED
}

enum VisitStatus {
  TO_CONFIRM
  CONFIRMED
  RESCHEDULED
  CANCELLED
  PAST
}

enum SignatureMode {
  SIMULATED
  PAPER
  ELECTRONIC
}

model SiteVisitSettings {
  id                   String   @id @default(uuid())
  site                 Site     @relation(fields: [siteId], references: [id], onDelete: Cascade)
  siteId               String   @unique
  isEnabled            Boolean  @default(false)
  weekdays             Int[]
  timeRanges           Json
  durationMinutes      Int      @default(20)
  minNoticeHours       Int      @default(24)
  requiresConfirmation Boolean  @default(true)
  visitorInstructions  String?
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt
}

model SiteDocumentRequirement {
  id         String       @id @default(uuid())
  site       Site         @relation(fields: [siteId], references: [id], onDelete: Cascade)
  siteId     String
  type       DocumentType
  isRequired Boolean      @default(false)
  createdAt  DateTime     @default(now())
  updatedAt  DateTime     @updatedAt

  @@unique([siteId, type])
}

model Visit {
  id               String      @id @default(uuid())
  site             Site        @relation(fields: [siteId], references: [id], onDelete: Cascade)
  siteId           String
  unit             Unit?       @relation(fields: [unitId], references: [id], onDelete: SetNull)
  unitId           String?
  visitor          User        @relation(fields: [visitorId], references: [id], onDelete: Cascade)
  visitorId        String
  startsAt         DateTime
  endsAt           DateTime
  proposedStartsAt DateTime?
  status           VisitStatus @default(TO_CONFIRM)
  message          String?
  decidedById      String?
  reminderSentAt   DateTime?
  createdAt        DateTime    @default(now())
  updatedAt        DateTime    @updatedAt
}

model DocumentRequest {
  id                  String                @id @default(uuid())
  application         Application           @relation(fields: [applicationId], references: [id], onDelete: Cascade)
  applicationId       String
  documentType        DocumentType
  reason              DocumentRequestReason
  message             String?
  dueAt               DateTime
  status              DocumentRequestStatus @default(OPEN)
  requestedById       String
  fulfilledDocument   Document?             @relation("RequestFulfilment", fields: [fulfilledDocumentId], references: [id])
  fulfilledDocumentId String?               @unique
  createdAt           DateTime              @default(now())
  updatedAt           DateTime              @updatedAt
}

// Relations inverses à ajouter :
// User         : visits Visit[]
// Site         : visitSettings SiteVisitSettings?, documentRequirements SiteDocumentRequirement[], visits Visit[]
// Unit         : visits Visit[]
// Application  : documents Document[], documentRequests DocumentRequest[]
// Document     : application Application? (applicationId), fulfilledRequest DocumentRequest? @relation("RequestFulfilment")

// Changement d'adresse email (W20). Relation inverse dans User : emailChanges EmailChange[]
model EmailChange {
  id        String    @id @default(uuid())
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  userId    String
  newEmail  String
  revert    Boolean   @default(false) // lien d'annulation envoyé à l'ancienne adresse
  tokenHash String    @unique
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime  @default(now())

  @@index([userId])
}

// Présentation du site (W19), champs à ajouter à model Site :
//   accessDays     SiteAccessDays?
//   accessOpensAt  String?        // « 07:00 » ; avec accessClosesAt, ou les deux vides (24h/24)
//   accessClosesAt String?
//   amenities      SiteAmenity[]  @default([])

enum SiteAccessDays {
  EVERY_DAY
  MON_SAT
  MON_FRI
}

enum SiteAmenity {
  CODE_GATE
  VIDEO_SURVEILLANCE
  LIGHTING
  VEHICLE_ACCESS
  TROLLEYS
  POWER_OUTLET
}
```

En cas de passage à Prisma 7, l'adresse de la base (`url`) quitte ce fichier pour `prisma.config.ts` ; le reste du schéma ne change pas.
