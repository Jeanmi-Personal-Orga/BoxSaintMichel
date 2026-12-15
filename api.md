# API Loumybox

Résumé de l'API REST telle qu'elle est écrite dans `apps/api`. La référence complète (corps des requêtes, réponses, codes d'erreur, phases) est la [Spécification de l'API](docs/Loumybox%20—%20Spécification%20de%20l'API.md). Les données sont décrites dans le [Modèle de données](docs/Loumybox%20—%20Modèle%20de%20données.md), et le cycle des loyers dans [Paiements](docs/Loumybox%20—%20Paiements.md).

Une seule API sert le site web et, plus tard, l'application mobile : `http://localhost:4000` en développement, `https://api.loumybox.fr` en production.

## Conventions

| Sujet            | Règle                                                                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format           | JSON en entrée et en sortie, champs en `camelCase`, dates ISO 8601 en UTC, montants en centimes                                                                                                                                                                 |
| Validation       | Chaque corps de requête est validé par un schéma Zod de `packages/shared`                                                                                                                                                                                       |
| Authentification | `Authorization: Bearer <jeton>` : jeton d'accès de 15 minutes, jeton de renouvellement de 30 jours (`POST /auth/refresh`). Sur le web, les jetons restent côté serveur Next, dans des cookies httpOnly. Les pages appellent `/api/proxy/…`, qui ajoute le jeton |
| Société courante | Les routes d'une société sont sous `/companies/:companyId/…`. Le rôle est vérifié à chaque appel                                                                                                                                                                |
| Erreurs          | `{ "error": { "code": "…", "message": "…" } }` : 400 données invalides, 401 non connecté, 403 rôle insuffisant, 404 introuvable ou d'une autre société, 409 règle métier, 429 trop de requêtes                                                                  |
| Limites          | 300 requêtes par minute. Connexion, inscription et mot de passe oublié : 10 par 15 minutes et par adresse IP. Demandes de location : 10 par heure                                                                                                               |

## Droits

Chaque route déclare qui peut l'appeler (`config.access`). L'API refuse de démarrer si une route n'en déclare pas (`src/auth/access.ts`).

| Valeur                    | Qui                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `public`                  | Tout le monde, sans connexion (page publique, inscription, invitations)                              |
| `connecté`                | Tout utilisateur connecté, pour ses propres données (`/me/…`, `/tenant/…`)                           |
| `OWNER`                   | Propriétaire de la société : société, membres, invitations, suppression                              |
| `OWNER, MANAGER`          | Propriétaire ou gestionnaire : toute la gestion courante (box, baux, paiements, demandes, documents) |
| `OWNER, MANAGER, PARTNER` | Les mêmes, plus l'associé en lecture seule : consultation uniquement                                 |

Un utilisateur qui n'est pas membre de la société reçoit 404, pour ne pas révéler qu'elle existe. Un membre sans le bon rôle reçoit 403. Un locataire n'est jamais membre d'une société : il passe par le portail `/tenant/…`, qui ne lui montre que ses propres baux.

## Routes

Les 116 routes de `apps/api/src/routes`, relevées dans le code le 11 décembre 2026 et tenues à jour depuis (W14 : PDF du bail ; W17 : dépôt et refus des documents du locataire ; W19 : photo du site ; W20 : changement d'adresse email ; W21 : vue « Toutes les sociétés »).

### Comptes et session

| Méthode | Route                   | Droits   | Fichier                  |
| ------- | ----------------------- | -------- | ------------------------ |
| POST    | `/auth/register`        | public   | `routes/auth.ts`         |
| POST    | `/auth/login`           | public   | `routes/auth.ts`         |
| POST    | `/auth/refresh`         | public   | `routes/auth.ts`         |
| POST    | `/auth/logout`          | connecté | `routes/auth.ts`         |
| GET     | `/me`                   | connecté | `routes/me.ts`           |
| PATCH   | `/me`                   | connecté | `routes/me.ts`           |
| POST    | `/me/password`          | connecté | `routes/me.ts`           |
| POST    | `/auth/password/forgot` | public   | `routes/password.ts`     |
| POST    | `/auth/password/reset`  | public   | `routes/password.ts`     |
| POST    | `/me/email`             | connecté | `routes/email-change.ts` |
| DELETE  | `/me/email`             | connecté | `routes/email-change.ts` |
| POST    | `/auth/email/confirm`   | public   | `routes/email-change.ts` |

### Sociétés, membres et invitations

| Méthode | Route                                             | Droits                  | Fichier                 |
| ------- | ------------------------------------------------- | ----------------------- | ----------------------- |
| GET     | `/me/companies`                                   | connecté                | `routes/companies.ts`   |
| POST    | `/companies`                                      | connecté                | `routes/companies.ts`   |
| GET     | `/companies/:companyId`                           | OWNER, MANAGER, PARTNER | `routes/companies.ts`   |
| PATCH   | `/companies/:companyId`                           | OWNER                   | `routes/companies.ts`   |
| DELETE  | `/companies/:companyId`                           | OWNER                   | `routes/companies.ts`   |
| GET     | `/companies/:companyId/dashboard`                 | OWNER, MANAGER, PARTNER | `routes/dashboard.ts`   |
| GET     | `/me/dashboard`                                   | connecté                | `routes/dashboard.ts`   |
| POST    | `/companies/:companyId/invitations`               | OWNER                   | `routes/invitations.ts` |
| GET     | `/companies/:companyId/invitations`               | OWNER                   | `routes/invitations.ts` |
| DELETE  | `/companies/:companyId/invitations/:invitationId` | OWNER                   | `routes/invitations.ts` |
| GET     | `/invitations`                                    | connecté                | `routes/invitations.ts` |
| POST    | `/invitations/:token/accept`                      | connecté                | `routes/invitations.ts` |
| GET     | `/companies/:companyId/members`                   | OWNER, MANAGER, PARTNER | `routes/members.ts`     |
| PATCH   | `/companies/:companyId/members/:membershipId`     | OWNER                   | `routes/members.ts`     |
| DELETE  | `/companies/:companyId/members/:membershipId`     | OWNER                   | `routes/members.ts`     |
| GET     | `/companies/:companyId/onboarding`                | OWNER                   | `routes/onboarding.ts`  |
| POST    | `/companies/:companyId/onboarding/complete`       | OWNER                   | `routes/onboarding.ts`  |

### Sites, box et page publique

| Méthode | Route                                              | Droits                  | Fichier            |
| ------- | -------------------------------------------------- | ----------------------- | ------------------ |
| GET     | `/public/sites`                                    | public                  | `routes/public.ts` |
| GET     | `/public/sites/:publicSlug`                        | public                  | `routes/public.ts` |
| GET     | `/public/sites/:publicSlug/photo`                  | public                  | `routes/public.ts` |
| GET     | `/public/sites/:publicSlug/units`                  | public                  | `routes/public.ts` |
| POST    | `/public/sites/:publicSlug/applications`           | connecté                | `routes/public.ts` |
| GET     | `/companies/:companyId/sites`                      | OWNER, MANAGER, PARTNER | `routes/sites.ts`  |
| POST    | `/companies/:companyId/sites`                      | OWNER, MANAGER          | `routes/sites.ts`  |
| GET     | `/companies/:companyId/sites/:siteId`              | OWNER, MANAGER, PARTNER | `routes/sites.ts`  |
| PATCH   | `/companies/:companyId/sites/:siteId`              | OWNER, MANAGER          | `routes/sites.ts`  |
| DELETE  | `/companies/:companyId/sites/:siteId`              | OWNER                   | `routes/sites.ts`  |
| GET     | `/companies/:companyId/sites/:siteId/photo`        | OWNER, MANAGER, PARTNER | `routes/sites.ts`  |
| PUT     | `/companies/:companyId/sites/:siteId/photo`        | OWNER, MANAGER          | `routes/sites.ts`  |
| DELETE  | `/companies/:companyId/sites/:siteId/photo`        | OWNER, MANAGER          | `routes/sites.ts`  |
| GET     | `/companies/:companyId/sites/:siteId/units`        | OWNER, MANAGER, PARTNER | `routes/sites.ts`  |
| POST    | `/companies/:companyId/sites/:siteId/units`        | OWNER, MANAGER          | `routes/sites.ts`  |
| POST    | `/companies/:companyId/sites/:siteId/units/import` | OWNER, MANAGER          | `routes/sites.ts`  |
| GET     | `/companies/:companyId/units/:unitId`              | OWNER, MANAGER, PARTNER | `routes/sites.ts`  |
| PATCH   | `/companies/:companyId/units/:unitId`              | OWNER, MANAGER          | `routes/sites.ts`  |
| DELETE  | `/companies/:companyId/units/:unitId`              | OWNER, MANAGER          | `routes/sites.ts`  |
| GET     | `/companies/:companyId/units/:unitId/access-code`  | OWNER, MANAGER          | `routes/sites.ts`  |

### Locataires, demandes et baux

| Méthode | Route                                                      | Droits                  | Fichier                  |
| ------- | ---------------------------------------------------------- | ----------------------- | ------------------------ |
| GET     | `/companies/:companyId/applications`                       | OWNER, MANAGER, PARTNER | `routes/applications.ts` |
| GET     | `/companies/:companyId/applications/:applicationId`        | OWNER, MANAGER          | `routes/applications.ts` |
| POST    | `/companies/:companyId/applications/:applicationId/accept` | OWNER, MANAGER          | `routes/applications.ts` |
| POST    | `/companies/:companyId/applications/:applicationId/reject` | OWNER, MANAGER          | `routes/applications.ts` |
| GET     | `/me/applications`                                         | connecté                | `routes/applications.ts` |
| POST    | `/me/applications/:applicationId/sign`                     | connecté                | `routes/applications.ts` |
| POST    | `/me/applications/:applicationId/cancel`                   | connecté                | `routes/applications.ts` |
| GET     | `/companies/:companyId/leases`                             | OWNER, MANAGER, PARTNER | `routes/leases.ts`       |
| POST    | `/companies/:companyId/leases`                             | OWNER, MANAGER          | `routes/leases.ts`       |
| GET     | `/companies/:companyId/leases/:leaseId`                    | OWNER, MANAGER, PARTNER | `routes/leases.ts`       |
| GET     | `/companies/:companyId/leases/:leaseId/pdf`                | OWNER, MANAGER, PARTNER | `routes/leases.ts`       |
| PATCH   | `/companies/:companyId/leases/:leaseId`                    | OWNER, MANAGER          | `routes/leases.ts`       |
| POST    | `/companies/:companyId/leases/:leaseId/activate`           | OWNER, MANAGER          | `routes/leases.ts`       |
| POST    | `/companies/:companyId/leases/:leaseId/end`                | OWNER, MANAGER          | `routes/leases.ts`       |
| GET     | `/companies/:companyId/tenants`                            | OWNER, MANAGER, PARTNER | `routes/tenants.ts`      |
| POST    | `/companies/:companyId/tenants`                            | OWNER, MANAGER          | `routes/tenants.ts`      |
| GET     | `/companies/:companyId/tenants/:tenantId`                  | OWNER, MANAGER, PARTNER | `routes/tenants.ts`      |
| PATCH   | `/companies/:companyId/tenants/:tenantId`                  | OWNER, MANAGER          | `routes/tenants.ts`      |

### Paiements, quittances et relances

| Méthode | Route                                                           | Droits                  | Fichier              |
| ------- | --------------------------------------------------------------- | ----------------------- | -------------------- |
| GET     | `/companies/:companyId/payments`                                | OWNER, MANAGER, PARTNER | `routes/payments.ts` |
| GET     | `/me/payments`                                                  | connecté                | `routes/payments.ts` |
| GET     | `/companies/:companyId/payments/export`                         | OWNER, MANAGER, PARTNER | `routes/payments.ts` |
| GET     | `/companies/:companyId/payments/:paymentId`                     | OWNER, MANAGER, PARTNER | `routes/payments.ts` |
| POST    | `/companies/:companyId/payments/:paymentId/confirm`             | OWNER, MANAGER          | `routes/payments.ts` |
| POST    | `/companies/:companyId/payments/:paymentId/cancel-confirmation` | OWNER                   | `routes/payments.ts` |
| GET     | `/companies/:companyId/payments/:paymentId/receipt`             | OWNER, MANAGER, PARTNER | `routes/payments.ts` |
| POST    | `/companies/:companyId/payments/:paymentId/remind`              | OWNER, MANAGER          | `routes/payments.ts` |

### Documents, pièces des candidats et emails

| Méthode | Route                                                                 | Droits                  | Fichier                         |
| ------- | --------------------------------------------------------------------- | ----------------------- | ------------------------------- |
| GET     | `/companies/:companyId/sites/:siteId/document-requirements`           | OWNER, MANAGER, PARTNER | `routes/candidate-documents.ts` |
| PUT     | `/companies/:companyId/sites/:siteId/document-requirements`           | OWNER, MANAGER          | `routes/candidate-documents.ts` |
| POST    | `/me/applications/:applicationId/documents`                           | connecté                | `routes/candidate-documents.ts` |
| DELETE  | `/me/applications/:applicationId/documents/:documentId`               | connecté                | `routes/candidate-documents.ts` |
| POST    | `/companies/:companyId/documents/:documentId/validate`                | OWNER, MANAGER          | `routes/candidate-documents.ts` |
| POST    | `/companies/:companyId/documents/:documentId/reject`                  | OWNER, MANAGER          | `routes/candidate-documents.ts` |
| POST    | `/companies/:companyId/applications/:applicationId/document-requests` | OWNER, MANAGER          | `routes/candidate-documents.ts` |
| GET     | `/companies/:companyId/documents`                                     | OWNER, MANAGER, PARTNER | `routes/documents.ts`           |
| POST    | `/companies/:companyId/documents`                                     | OWNER, MANAGER          | `routes/documents.ts`           |
| GET     | `/companies/:companyId/documents/:documentId/file`                    | OWNER, MANAGER, PARTNER | `routes/documents.ts`           |
| DELETE  | `/companies/:companyId/documents/:documentId`                         | OWNER, MANAGER          | `routes/documents.ts`           |
| GET     | `/companies/:companyId/emails`                                        | OWNER, MANAGER          | `routes/emails.ts`              |
| GET     | `/companies/:companyId/emails/:emailId`                               | OWNER, MANAGER          | `routes/emails.ts`              |
| PATCH   | `/companies/:companyId/emails/:emailId`                               | OWNER, MANAGER          | `routes/emails.ts`              |
| POST    | `/companies/:companyId/emails`                                        | OWNER, MANAGER          | `routes/emails.ts`              |
| GET     | `/companies/:companyId/vault`                                         | OWNER, MANAGER, PARTNER | `routes/emails.ts`              |
| POST    | `/webhooks/inbound-email`                                             | secret partagé          | `routes/emails.ts`              |

### Visites

| Méthode | Route                                                | Droits                  | Fichier            |
| ------- | ---------------------------------------------------- | ----------------------- | ------------------ |
| GET     | `/companies/:companyId/sites/:siteId/visit-settings` | OWNER, MANAGER, PARTNER | `routes/visits.ts` |
| PUT     | `/companies/:companyId/sites/:siteId/visit-settings` | OWNER, MANAGER          | `routes/visits.ts` |
| GET     | `/public/sites/:publicSlug/visit-slots`              | public                  | `routes/visits.ts` |
| POST    | `/public/sites/:publicSlug/visits`                   | connecté                | `routes/visits.ts` |
| GET     | `/me/visits`                                         | connecté                | `routes/visits.ts` |
| POST    | `/me/visits/:visitId/accept-slot`                    | connecté                | `routes/visits.ts` |
| POST    | `/me/visits/:visitId/cancel`                         | connecté                | `routes/visits.ts` |
| GET     | `/companies/:companyId/visits`                       | OWNER, MANAGER, PARTNER | `routes/visits.ts` |
| POST    | `/companies/:companyId/visits/:visitId/confirm`      | OWNER, MANAGER          | `routes/visits.ts` |
| POST    | `/companies/:companyId/visits/:visitId/propose-slot` | OWNER, MANAGER          | `routes/visits.ts` |
| POST    | `/companies/:companyId/visits/:visitId/cancel`       | OWNER, MANAGER          | `routes/visits.ts` |

### Portail locataire

| Méthode | Route                                            | Droits         | Fichier                   |
| ------- | ------------------------------------------------ | -------------- | ------------------------- |
| POST    | `/companies/:companyId/tenants/:tenantId/invite` | OWNER, MANAGER | `routes/tenant-portal.ts` |
| GET     | `/tenant-invitations/:token`                     | public         | `routes/tenant-portal.ts` |
| POST    | `/tenant-invitations/:token/accept`              | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/leases`                                 | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/leases/:leaseId`                        | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/leases/:leaseId/pdf`                    | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/payments`                               | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/payments/:paymentId/receipt`            | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/documents`                              | connecté       | `routes/tenant-portal.ts` |
| POST    | `/tenant/documents`                              | connecté       | `routes/tenant-portal.ts` |
| GET     | `/tenant/documents/:documentId/file`             | connecté       | `routes/tenant-portal.ts` |
| PATCH   | `/tenant/profile`                                | connecté       | `routes/tenant-portal.ts` |
| POST    | `/tenant/messages`                               | connecté       | `routes/tenant-portal.ts` |

### Santé

| Méthode | Route     | Droits | Fichier            |
| ------- | --------- | ------ | ------------------ |
| GET     | `/health` | public | `routes/health.ts` |

## Écarts avec la spécification

Comparaison des routes du code et de celles de la spécification, le 12 décembre 2026 : il ne manque que les routes de la phase 3.

| Route de la spécification                             | Dans le code                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------- |
| `GET /companies/:companyId/tenants/:tenantId/iban`    | Phase 3 : aucune donnée bancaire n'est collectée pendant la bêta |
| `POST /webhooks/payments`, `POST /webhooks/signature` | Phase 3                                                          |

La spécification a été corrigée en même temps : la pièce du candidat se dépose par `POST /me/applications/:applicationId/documents` (le candidat est connecté), et `GET /health` y est ajoutée.

## Bail en PDF et code d'accès

- **Bail en PDF** (`leases/document.ts`) : produit à chaque téléchargement, d'après le bail enregistré. Il reprend les lignes et les conditions de la page « Votre bail » (`LEASE_CLAUSES` de `@loumybox/shared`) et l'état de la signature.
- **Email du code d'accès** (`leases/access-code.ts`) : envoyé quand le code devient visible dans l'espace du locataire (bail actif, premier paiement reçu, code renseigné). Il part au paiement confirmé, ou à la saisie du code si le paiement est déjà là. Une seule fois par bail (`Lease.accessCodeSentAt`), puis de nouveau si le propriétaire change le code. La copie rangée dans « Documents et emails » masque le code.

Exemples : `docs/exemples/bail-code-acces`.

## Documents déposés par le locataire

- **Dépôt** (`POST /tenant/documents?leaseId=…&type=…&validUntil=…`, le corps est le fichier) : pour un bail signé ou en cours. Une attestation d'assurance (`INSURANCE_CERTIFICATE`) demande sa date de fin, pas encore passée ; un autre document (`OTHER`) n'en demande pas. Le document passe « à vérifier » (`reviewStatus: PENDING`). Le propriétaire et le gestionnaire sont prévenus par email. Une nouvelle attestation remplace celle pas encore validée.
- **Revue** : `POST …/documents/:documentId/validate`, ou `…/reject` avec un message facultatif, envoyé au locataire par email (copie rangée dans « Documents et emails »). Le refus ne vaut que pour un document déposé depuis l'espace locataire : une pièce de demande de location se redemande, avec un motif et un délai.
- **Bandeau** : `TenantLease.insuranceNeeded` vaut `true` quand le site demande l'attestation d'assurance (réglage des pièces demandées) et que le locataire n'en a aucune en cours : à vérifier ou validée, et pas expirée.

Exemples : `docs/exemples/attestation-assurance`.

## Présentation du site

- **Horaires d'accès** (`PATCH …/sites/:siteId`) : `accessDays` (`EVERY_DAY`, `MON_SAT`, `MON_FRI`, ou `null` pour ne rien afficher), `accessOpensAt` et `accessClosesAt` (« HH:MM », les deux ou aucune : sans heures, 24 h sur 24 ; la fermeture après l'ouverture). Affichés sur la page publique (« Accès 7j/7, de 7h à 21h ») et sous le code d'accès du locataire (« 7j/7 · 6h – 22h »), mis en forme par `accessText` et `accessShortText` de `@loumybox/shared`.
- **Équipements** : `amenities`, parmi `CODE_GATE`, `VIDEO_SURVEILLANCE`, `LIGHTING`, `VEHICLE_ACCESS`, `TROLLEYS`, `POWER_OUTLET` (libellés : `SITE_AMENITY_LABELS`). Les doublons sont retirés.
- **Photo** (`PUT …/sites/:siteId/photo`, le corps est l'image : JPEG, PNG ou WebP, 10 Mo au plus) : réencodée en JPEG par `sharp` (`sites/presentation.ts`), tournée selon l'appareil, 1 920 px de côté au plus, sans ses métadonnées (date, appareil, position GPS). L'ancienne est effacée. La page publique la reçoit dans `photoUrl` (`/public/sites/:publicSlug/photo?v=…`, `v` change avec la photo ; gardée un jour en cache).

Exemples : `docs/exemples/site-photo-horaires`.

## Changement d'adresse email

- `POST /me/email` (`newEmail`, `currentPassword`) : 202 `{ pendingEmail }`, et un lien `/email/:token` part à la nouvelle adresse (24 heures, usage unique). Mot de passe faux : 400 sur `currentPassword` ; adresse actuelle : 400 sur `newEmail` ; adresse d'un autre compte : 409 `EMAIL_TAKEN`. Une nouvelle demande remplace la précédente ; `DELETE /me/email` l'annule. `GET /me` donne `pendingEmail` tant qu'elle attend.
- `POST /auth/email/confirm` (`token`, sans session) : l'adresse du compte et celle de ses fiches locataire changent, la session reste ouverte. L'ancienne adresse reçoit un avis avec un lien d'annulation (7 jours) : ouvert, il remet l'ancienne adresse et ferme toutes les sessions (`reverted: true`). Lien utilisé, remplacé ou expiré : 400 `EMAIL_LINK_INVALID`.
- Sur le web, la page `/email/[token]` demande un clic sur « Confirmer » ; le relais `/api/session/email/confirm` efface les cookies après une annulation.

Exemples : `docs/exemples/changer-email`.

## Toutes les sociétés

Pour qui est membre de plusieurs sociétés (maquettes « Web / D / 01 », « D / 02 » et « Navigation / 03 », W21). Chaque route prend toutes les sociétés de l'utilisateur, quel que soit son rôle (tous lisent) :

- `GET /me/dashboard?month=` : le tableau de bord additionné. `companies` donne en plus les loyers du mois de chacune (onglets de la carte « Où en sont les loyers »). Chaque chose à traiter et chaque évènement porte son `companyId`, pour y mener.
- `GET /me/payments` : mêmes filtres que `GET /companies/:companyId/payments`, chaque ligne avec sa `company` (`id`, `name`).
- `GET /me/companies` : la page « Sociétés » (adresse email dédiée, siège, sites, box loués, autres membres). Les invitations en attente ne vont qu'au propriétaire.

Sur le web, `?societes=toutes` sur le tableau de bord et le suivi des paiements ; le sélecteur de l'en-tête propose « Toutes les sociétés ». Une échéance d'une autre société s'ouvre dans le suivi de celle-ci. « Ajouter une société » ouvre la prise en main d'une nouvelle société (`/gestion/prise-en-main?nouvelle=1`).

Exemples : `docs/exemples/toutes-les-societes`.

## Webhook entrant

`POST /webhooks/inbound-email` reçoit les emails envoyés à l'adresse d'une société (`abcsci@loumybox.fr`), et les range sur le locataire et le box de l'expéditeur. Le service d'emails l'appelle avec l'en-tête `x-loumybox-secret` (variable `INBOUND_WEBHOOK_SECRET`). Sans secret, la route est fermée en production. Exemple : `docs/exemples/emails-ranges`.

**Pièces jointes** (W18, `emails/attachments.ts`) : `attachments: [{ filename, contentType, content }]`, le contenu en base64, 10 pièces et 25 Mo au plus. Les PDF et les photos de 10 Mo au plus, reconnus à leur contenu, sont gardés comme documents (`OTHER`, chiffrés, avec leur nom). Les autres sont nommés dans `EmailMessage.droppedAttachments`. Les pièces jointes sont rangées avec l'email : même box, même site, même locataire, à la réception puis à chaque rangement à la main (`PATCH …/emails/:emailId`). Tant que l'email n'est rangé nulle part, elles restent sur lui : absentes des documents de la société et du coffre-fort, mais téléchargeables depuis l'email. L'associé ne les voit pas, comme les emails. Exemple : `docs/exemples/pieces-jointes`.

Les webhooks de paiement en ligne et de signature électronique sont prévus pour la phase 3.

## Tâches planifiées

L'API lance elle-même ses tâches quotidiennes, à l'heure de Paris (`src/jobs/scheduler.ts`, liste dans `src/server.ts`). Chaque tâche tourne une fois par jour, à partir de son heure.

| Heure | Tâche                                                                              |
| ----- | ---------------------------------------------------------------------------------- |
| 1 h   | Visites passées                                                                    |
| 3 h   | Expiration des demandes (7 jours), expiration des pièces redemandées, fin des baux |
| 4 h   | Nettoyage RGPD des documents                                                       |
| 6 h   | Création des échéances du mois                                                     |
| 7 h   | Passage en retard                                                                  |
| 9 h   | Relances à 5, 15 et 30 jours                                                       |
| 18 h  | Rappel des visites du lendemain                                                    |

## Essayer

```sh
docker compose up -d && docker compose exec api npm run db:seed
curl -s localhost:4000/health
curl -s localhost:4000/public/sites/box-saint-michel
TOKEN=$(curl -s localhost:4000/auth/login -H 'content-type: application/json' \
  -d '{"email":"proprietaire@demo.loumybox.fr","password":"demo1234"}' | jq -r .accessToken)
curl -s localhost:4000/me -H "authorization: Bearer $TOKEN"
```

Des réponses réelles sont rangées dans `docs/exemples/api`.
