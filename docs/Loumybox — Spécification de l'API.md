# Loumybox — Spécification de l'API

## Conventions

Une seule API REST sert le site et l'application mobile, sous `https://api.loumybox.fr/`. Les rôles cités dans les tableaux sont ceux du modèle de données : OWNER (propriétaire), MANAGER (gestionnaire), PARTNER (associé), TENANT (locataire sur son portail), PUBLIC (sans connexion).

| Sujet | Règle |
| --- | --- |
| Format | JSON en entrée et en sortie ; champs en `camelCase` ; dates en ISO 8601 (UTC) ; montants en centimes |
| Authentification | En-tête `Authorization: Bearer <jeton>` ; jeton d'accès de 15 minutes, jeton de renouvellement de 30 jours |
| Société courante | Toutes les routes d'une société sont sous `/companies/:companyId/…` ; l'API vérifie le rôle de l'utilisateur dans cette société à chaque appel |
| Validation | Chaque corps de requête est validé par un schéma Zod de `packages/shared` |
| Pagination | Paramètres `cursor` et `limit` (20 par défaut, 100 au plus) ; la réponse renvoie `items` et `nextCursor` |
| Tri et filtres | Paramètres `sort` et `filter[champ]`, par exemple `filter[status]=LATE` |
| Limitation | 10 tentatives de connexion par 15 minutes et par adresse IP ; 300 requêtes par minute et par utilisateur |

**Erreurs** : une réponse d'erreur a toujours la forme `{ "error": { "code": "UNIT_ALREADY_LEASED", "message": "…" } }`.

| Statut HTTP | Quand |
| --- | --- |
| 400 | Données invalides (le détail Zod est dans `error.details`) |
| 401 | Pas connecté ou jeton expiré |
| 403 | Connecté, mais rôle insuffisant dans cette société |
| 404 | Introuvable, ou appartient à une autre société (on ne révèle pas qu'il existe) |
| 409 | Conflit avec une règle métier (box déjà loué, dernier propriétaire, etc.) |
| 429 | Trop de requêtes |

## Comptes, sociétés, membres et invitations

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| POST | `/auth/register` | PUBLIC | Crée un compte (email, mot de passe, nom) |
| POST | `/auth/login` | PUBLIC | Renvoie le jeton d'accès et le jeton de renouvellement |
| POST | `/auth/refresh` | PUBLIC | Renouvelle le jeton d'accès |
| POST | `/auth/logout` | Tous | Invalide le jeton de renouvellement |
| POST | `/auth/password/forgot` | PUBLIC | Envoie un lien de réinitialisation (valable une heure, une fois) ; répond toujours 204, que le compte existe ou non |
| POST | `/auth/password/reset` | PUBLIC | Change le mot de passe avec le lien reçu et ferme toutes les sessions ; lien utilisé, remplacé ou expiré : 400 `RESET_LINK_INVALID` |
| POST | `/auth/email/confirm` | PUBLIC | Confirme la nouvelle adresse avec le lien reçu ; l'ancienne reçoit un lien d'annulation (7 jours) qui la remet et ferme toutes les sessions. Lien utilisé ou expiré : 400 `EMAIL_LINK_INVALID` |
| GET | `/health` | PUBLIC | État de l'API et de la base (surveillance, Docker) |
| GET | `/me` | Tous | Profil et liste des sociétés de l'utilisateur, avec son rôle dans chacune |
| GET | `/me/companies` | Tous | Page « Sociétés » : chaque société de l'utilisateur, ses sites, box loués et autres membres ; invitations en attente pour le propriétaire seulement |
| PATCH | `/me` | Tous | Modifie le prénom, le nom et le téléphone ; l'email ne change pas ici. Renvoie le profil comme `GET /me` |
| POST | `/me/password` | Tous | Change le mot de passe avec l'actuel (`currentPassword`, `newPassword`, règle de V1). Mot de passe actuel faux : 400, détail sur `currentPassword`. Supprime toutes les sessions, puis renvoie de nouveaux jetons (sur le web, le relais les range dans les cookies). 10 essais par 15 minutes |
| POST | `/me/email` | Tous | Demande une nouvelle adresse (`newEmail`, `currentPassword`) : 202, lien de confirmation envoyé à la nouvelle (24 h). Adresse d'un autre compte : 409 `EMAIL_TAKEN`. L'adresse ne change qu'à la confirmation |
| DELETE | `/me/email` | Tous | Annule la demande en attente (`pendingEmail` de `GET /me`) |
| POST | `/companies` | Tous | Crée une société ; le créateur en devient propriétaire |
| GET | `/companies/:companyId` | OWNER, MANAGER, PARTNER | Détail de la société (IBAN masqué sauf pour OWNER) |
| PATCH | `/companies/:companyId` | OWNER | Modifie nom, SIRET, adresse, IBAN, logo |
| DELETE | `/companies/:companyId` | OWNER | Supprime la société si elle n'a plus de bail actif |
| GET | `/companies/:companyId/onboarding` | OWNER | Prise en main : étape où reprendre (`SITE`, `UNITS`, `PARTNERS`, `DONE`), société, premier site, nombre de box, invitations en attente |
| POST | `/companies/:companyId/onboarding/complete` | OWNER | Termine la prise en main (« Terminer » ou « Passer cette étape ») ; sans effet si elle l'est déjà |
| GET | `/companies/:companyId/dashboard` | OWNER, MANAGER, PARTNER | Box par statut, loyers du mois (payés, en attente, en retard, à venir), à traiter, sept prochains jours, calendrier (`?month=AAAA-MM`) |
| GET | `/me/dashboard` | Tous | Tableau de bord de toutes les sociétés de l'utilisateur, additionné, avec les loyers du mois de chacune (`companies`) |
| GET | `/companies/:companyId/members` | OWNER, MANAGER, PARTNER | Liste des membres et de leurs rôles |
| PATCH | `/companies/:companyId/members/:membershipId` | OWNER | Change le rôle d'un membre |
| DELETE | `/companies/:companyId/members/:membershipId` | OWNER | Retire un membre (refusé pour le dernier propriétaire) |
| POST | `/companies/:companyId/invitations` | OWNER | Invite par email avec un rôle ; lien valable 7 jours |
| GET | `/companies/:companyId/invitations` | OWNER | Invitations en attente |
| DELETE | `/companies/:companyId/invitations/:invitationId` | OWNER | Annule une invitation |
| GET | `/invitations` | Tous | Invitations reçues par l'utilisateur connecté |
| POST | `/invitations/:token/accept` | Tous | Accepte une invitation et crée le lien avec la société |

## Sites et box

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/sites` | OWNER, MANAGER, PARTNER | Liste des sites avec le nombre de box par statut |
| POST | `/companies/:companyId/sites` | OWNER, MANAGER | Crée un site |
| GET | `/companies/:companyId/sites/:siteId` | OWNER, MANAGER, PARTNER | Détail d'un site |
| PATCH | `/companies/:companyId/sites/:siteId` | OWNER, MANAGER | Modifie nom, adresse, mode de location, publication, horaires d'accès, équipements |
| PUT / DELETE | `/companies/:companyId/sites/:siteId/photo` | OWNER, MANAGER | Envoie (corps : l'image) ou retire la photo du site ; réduite à 1 920 px, JPEG, sans métadonnées |
| GET | `/companies/:companyId/sites/:siteId/photo` | OWNER, MANAGER, PARTNER | Photo du site, pour l'aperçu |
| DELETE | `/companies/:companyId/sites/:siteId` | OWNER | Supprime le site s'il n'a aucun bail actif |
| GET | `/companies/:companyId/sites/:siteId/units` | OWNER, MANAGER, PARTNER | Box du site avec statut et position sur le plan |
| POST | `/companies/:companyId/sites/:siteId/units` | OWNER, MANAGER | Crée un box |
| POST | `/companies/:companyId/sites/:siteId/units/import` | OWNER, MANAGER | Importe des box depuis un fichier Excel ou CSV ; renvoie les lignes créées et les lignes en erreur. Avec `?dryRun=1` : aperçu sans rien créer (colonnes reconnues, box retenus, lignes ignorées) |
| GET | `/companies/:companyId/units/:unitId` | OWNER, MANAGER, PARTNER | Fiche du box : bail en cours, historique, documents |
| PATCH | `/companies/:companyId/units/:unitId` | OWNER, MANAGER | Modifie référence, surface, prix, dépôt, position, code d'accès |
| DELETE | `/companies/:companyId/units/:unitId` | OWNER, MANAGER | Supprime un box sans bail |
| GET | `/companies/:companyId/units/:unitId/access-code` | OWNER, MANAGER | Renvoie le code d'accès en clair (tracé dans le journal) |

**Page publique** (sans connexion, uniquement pour un site publié)

| Méthode | Route | Effet |
| --- | --- | --- |
| GET | `/public/sites/:publicSlug` | Nom, adresse, photo (`photoUrl`), horaires d'accès, équipements, description, mode de location |
| GET | `/public/sites/:publicSlug/photo` | Photo du site, seulement s'il est public ; gardée un jour en cache |
| GET | `/public/sites/:publicSlug/units` | Box libres : référence, surface, prix, position sur le plan (jamais le locataire ni le code) |
| POST | `/public/sites/:publicSlug/applications` | Crée une demande ou une location directe : identité, contact, préférence de paiement, date d'entrée souhaitée et usage (facultatifs, date non passée) ; demande d'être connecté (compte obligatoire, créé à l'étape 2 du tunnel) ; le box passe en attente |
| POST | `/me/applications/:applicationId/documents` | Connecté | Ajoute une pièce du candidat (stockée chiffrée), une fois connecté ; détail dans « Visites, documents demandés et vérification des pièces ». Le RIB s'ajoutera en phase 3, aucune donnée bancaire n'étant collectée pendant la bêta |

## Locataires, demandes et baux

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/tenants` | OWNER, MANAGER, PARTNER | Liste des locataires (sans RIB) |
| POST | `/companies/:companyId/tenants` | OWNER, MANAGER | Crée une fiche locataire |
| GET | `/companies/:companyId/tenants/:tenantId` | OWNER, MANAGER, PARTNER | Fiche locataire, baux et paiements |
| PATCH | `/companies/:companyId/tenants/:tenantId` | OWNER, MANAGER | Modifie coordonnées, RIB, préférence de paiement |
| GET | `/companies/:companyId/tenants/:tenantId/iban` | OWNER, MANAGER | Renvoie le RIB en clair (tracé dans le journal) — phase 3 |
| POST | `/companies/:companyId/tenants/:tenantId/invite` | OWNER, MANAGER | Invite le locataire à son espace : email « [Société] vous invite sur Loumybox », lien valable 7 jours ; une nouvelle invitation remplace l'ancienne. 409 `TENANT_ALREADY_LINKED` si son compte est déjà rattaché. La fiche (`GET …/tenants/:tenantId`) dit `portal` : `LINKED`, `INVITED` ou `NONE`. Exemples : `docs/exemples/portail-locataire` |
| GET | `/companies/:companyId/applications` | OWNER, MANAGER, PARTNER | Demandes, filtrables par statut |
| GET | `/companies/:companyId/applications/:applicationId` | OWNER, MANAGER | Détail d'une demande avec les pièces du candidat |
| POST | `/companies/:companyId/applications/:applicationId/accept` | OWNER, MANAGER | Accepte : le box passe en attente, un bail brouillon est créé, le candidat est prévenu. Refusé si la demande n'est plus en attente (409 `APPLICATION_NOT_PENDING`), si une pièce exigée avant la décision manque, la pièce d'identité toujours (409 `DOCUMENTS_MISSING`), ou si une pièce reçue n'est pas validée (409 `DOCUMENTS_NOT_VALIDATED`). Exemples : `docs/exemples/verification-reglages` |
| POST | `/companies/:companyId/applications/:applicationId/reject` | OWNER, MANAGER | Refuse : le candidat est prévenu, ses pièces sont programmées pour suppression |
| GET | `/companies/:companyId/leases` | OWNER, MANAGER, PARTNER | Baux, filtrables par statut, site ou locataire |
| POST | `/companies/:companyId/leases` | OWNER, MANAGER | Crée un bail brouillon pour un box et un locataire |
| GET | `/companies/:companyId/leases/:leaseId` | OWNER, MANAGER, PARTNER | Détail du bail |
| GET | `/companies/:companyId/leases/:leaseId/pdf` | OWNER, MANAGER, PARTNER | Le bail en PDF, produit d'après le bail enregistré (brouillon, en cours ou terminé) |
| PATCH | `/companies/:companyId/leases/:leaseId` | OWNER, MANAGER | Modifie un bail brouillon (dates, loyer, dépôt, jour de paiement) |
| POST | `/companies/:companyId/leases/:leaseId/activate` | OWNER, MANAGER | Active le bail : crée l'échéance du dépôt et la première échéance de loyer ; box occupé |
| POST | `/companies/:companyId/leases/:leaseId/end` | OWNER, MANAGER | Termine le bail à une date ; le box redevient libre à cette date |

## Paiements, quittances et relances

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/payments` | OWNER, MANAGER, PARTNER | Échéances, filtrables par mois, statut, site ou locataire ; totaux en tête de réponse |
| GET | `/me/payments` | Tous | Suivi des paiements de toutes les sociétés de l'utilisateur, mêmes filtres ; chaque ligne avec sa société |
| GET | `/companies/:companyId/payments/:paymentId` | OWNER, MANAGER, PARTNER | Détail d'une échéance, avec ses relances |
| POST | `/companies/:companyId/payments/:paymentId/confirm` | OWNER, MANAGER | Enregistre un paiement reçu (montant, date, mode) ; PAID ou PARTIAL ; quittance générée et envoyée si PAID |
| POST | `/companies/:companyId/payments/:paymentId/cancel-confirmation` | OWNER | Annule une confirmation saisie par erreur (tracé dans le journal) |
| POST | `/companies/:companyId/payments/:paymentId/remind` | OWNER, MANAGER | Envoie une relance manuelle |
| GET | `/companies/:companyId/payments/:paymentId/receipt` | OWNER, MANAGER, PARTNER | Télécharge la quittance ou le reçu en PDF |
| GET | `/companies/:companyId/payments/export` | OWNER, MANAGER, PARTNER | Export CSV des échéances d'une période, pour la comptabilité |

Les échéances ne se créent pas par l'API : la tâche planifiée les crée chaque mois, et l'activation d'un bail crée les premières.

**Règles des paiements saisis**

- **Liste** : filtres `month` (AAAA-MM, sur la date d'échéance), `status`, `siteId`, `tenantId`, `leaseId`, pagination `cursor` et `limit` (100 par défaut, 200 au plus). Les totaux (`count`, `dueCents`, `paidCents`, `remainingCents`, `lateCents`, `byStatus`) couvrent tout le filtre, pas seulement la page.
- **Saisie** : `{ amountCents, paidAt, method }`, avec `method` parmi CHECK, CASH et TRANSFER en bêta. Le montant s'ajoute à ce qui a déjà été versé.
  - Il est refusé s'il dépasse le reste dû (`PAYMENT_TOO_LARGE`) ou si l'échéance est soldée (`PAYMENT_ALREADY_PAID`).
  - La date du paiement ne peut pas être à venir.
  - Deux saisies simultanées ne peuvent pas dépasser le montant dû : la base refuse celle qui ne tient plus.
- **Statut** : soldée, l'échéance est PAID. Non soldée et dépassée, elle est LATE, même payée en partie. Sinon, elle est PARTIAL si une somme a été versée, PENDING sinon.
- **Annulation** : retire tout ce qui a été saisi sur l'échéance, avec sa quittance ou son reçu. L'échéance redevient PENDING, ou LATE si sa date est passée. Sans saisie, l'annulation est refusée (`PAYMENT_NOT_CONFIRMED`).
- **Quittance ou reçu** : émis à chaque saisie et envoyé au locataire, avec le PDF en pièce jointe.
  - **Quittance** : loyer soldé. Elle est numérotée par société et par année, sans trou (`ABCSCI-2027-0042`). Le numéro est gardé si la saisie est annulée, et la quittance réémise le reprend.
  - **Reçu de dépôt de garantie** : dépôt soldé, sans numéro.
  - **Reçu de paiement** : paiement partiel, sans numéro. Il est remplacé par la quittance au paiement complet.
  - **Téléchargement** (`GET …/receipt`) : il émet le document s'il manque (échec d'envoi, paiement saisi avant les quittances), sans email. Sans paiement saisi, la réponse est 404.
  - **Exemples** : [`docs/exemples/paiements`](exemples/paiements/README.md).
- **Relances** :
  - **Tâche de 9 h** : elle envoie le niveau atteint, une seule fois par échéance. Le niveau 1 part à 5 jours de retard, le 2 à 15 jours, le 3 à 30 jours.
  - **Après une interruption** : seul le plus haut niveau atteint part. Loumybox s'arrête au niveau 3.
  - **Échec d'envoi** : rien n'est noté, et la relance repart au passage suivant.
  - **Relance manuelle** (`POST …/remind`) : réservée aux échéances en retard (`PAYMENT_NOT_LATE` sinon), une par 24 heures (`REMINDER_TOO_SOON`). Elle prend le texte du retard atteint et est enregistrée au niveau 0. Elle ne remplace pas les relances automatiques.
  - **Réponses** : elles vont à la société (`Reply-To`).
- **Tableau de bord** (`GET …/dashboard`) : loyers du mois en cours à Paris, dépôts exclus ; une échéance payée en partie compte pour son reste dans son groupe. « À traiter » : retards regroupés par bail (le plus ancien d'abord), visites à confirmer à venir, demandes en attente (la plus ancienne d'abord). `month` ne change que le calendrier. Exemples : `docs/exemples/tableau-de-bord`.
- **Prise en main** (`…/onboarding`) : l'étape se déduit de ce qui existe (pas de site → `SITE`, pas de box → `UNITS`, sinon `PARTNERS`), jusqu'à `POST …/complete` qui note `onboardedAt` (`DONE`). `GET /me` donne `onboardedAt` pour chaque société. Exemples : `docs/exemples/prise-en-main`.
- **Export comptable** (`GET …/payments/export`) :
  - **Filtres** : ceux du suivi, sans pagination. Une ligne par échéance, triée par date d'échéance puis par box.
  - **Format** : CSV UTF-8 avec BOM, séparateur `;`, virgule décimale, dates `JJ/MM/AAAA`, fins de ligne CRLF. Colonnes : société, site, box, locataire, type, période, montant dû, montant payé, date de paiement, mode, statut, n° de quittance.
  - **Fichier** : `paiements-<SOCIÉTÉ>-<AAAA-MM>.csv` (`Content-Disposition: attachment`), jamais mis en cache.
  - **Sécurité** : les textes saisis qui commencent par `= + - @` sont neutralisés (apostrophe).

## Documents, emails et portail locataire

**Documents**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/documents` | OWNER, MANAGER, PARTNER | Documents, filtrables par site, box, bail, locataire ou type ; les pièces d'identité n'apparaissent que pour OWNER et MANAGER |
| POST | `/companies/:companyId/documents` | OWNER, MANAGER | Envoi d'un fichier (PDF ou image, 10 Mo au plus, photos compressées) avec son rattachement et son type |
| GET | `/companies/:companyId/documents/:documentId/file` | Selon le type | Télécharge le fichier après contrôle des droits |
| DELETE | `/companies/:companyId/documents/:documentId` | OWNER, MANAGER | Supprime le document et son fichier |

**Emails**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/emails` | OWNER, MANAGER | Emails reçus et envoyés, les plus récents d'abord, par pages de 50. Filtres : `direction` (`IN`, `OUT`), `siteId`, `unitId`, `tenantId`, `unfiled=true` (ni box ni locataire), `q` (objet ou adresse). Exemples : `docs/exemples/emails-ranges` |
| GET | `/companies/:companyId/emails/:emailId` | OWNER, MANAGER | Contenu d'un email (texte). Pièces jointes : pas encore conservées |
| PATCH | `/companies/:companyId/emails/:emailId` | OWNER, MANAGER | Rattache à la main un email au bon box ou locataire (`unitId`, `tenantId`, `null` pour retirer) ; 404 si le box ou le locataire n'est pas de la société |
| POST | `/companies/:companyId/emails` | OWNER, MANAGER | Envoie un email à un locataire au nom de la société (« ABCSCI via Loumybox », réponse vers son adresse dédiée) et le range dans son box (celui de la réponse, sinon son seul bail actif). 502 `EMAIL_NOT_SENT` si l'envoi échoue |
| GET | `/companies/:companyId/vault` | OWNER, MANAGER, PARTNER | Coffre-fort : adresse dédiée, documents et emails comptés par société, site et box, emails à ranger (sans les emails pour l'associé) |

**Portail locataire** (rôle TENANT : seulement ses propres baux, toutes sociétés confondues). Un compte voit les baux des fiches locataire qui lui sont rattachées : à la demande de location en ligne, ou en acceptant une invitation. Exemples : `docs/exemples/portail-locataire`

| Méthode | Route | Effet |
| --- | --- | --- |
| GET | `/tenant-invitations/:token` | Public. Ce que montre le lien d'invitation : prénom, société, box, adresse invitée, et si un compte existe déjà à cette adresse. 404 `INVITATION_INVALID` si le lien a expiré ou a servi |
| POST | `/tenant-invitations/:token/accept` | Rattache la fiche au compte connecté, qui doit avoir l'adresse invitée (403 `INVITATION_EMAIL_MISMATCH`) ; une seule fois |
| GET | `/tenant/leases` | Ses baux (actifs, en préparation, terminés depuis moins d'un an) : box, site, société et propriétaire, loyer, mode de paiement, coordonnées bancaires pour un virement, prochaine échéance |
| GET | `/tenant/leases/:leaseId` | Détail d'un bail et code d'accès du box, donné une fois le bail actif et un premier paiement reçu |
| GET | `/tenant/leases/:leaseId/pdf` | Son bail en PDF, brouillon à signer compris |
| GET | `/tenant/payments` | Ses échéances échues et du mois à venir : payées, à venir, en retard |
| GET | `/tenant/payments/:paymentId/receipt` | Télécharge sa quittance (ou le reçu d'un dépôt ou d'un paiement partiel), émise si elle manque |
| GET | `/tenant/documents` | Ses documents : bail, état des lieux, quittances, pièces qu'il a transmises (jamais les photos ni les notes du propriétaire) |
| GET | `/tenant/documents/:documentId/file` | Télécharge un de ces documents |
| POST | `/tenant/documents` | Dépose un document pour un de ses baux : attestation d'assurance (avec sa date de fin) ou autre document. Le propriétaire est prévenu et le valide ou le refuse |
| PATCH | `/tenant/profile` | Téléphone et préférence de paiement, sur toutes ses fiches. 409 `TENANT_NOT_LINKED` sans fiche rattachée |
| POST | `/tenant/messages` | Écrit au propriétaire : le message est rangé dans les emails de la société (entrant, rattaché au box et au locataire) et envoyé au propriétaire et aux gestionnaires, réponse au locataire |

## Visites, documents demandés et vérification des pièces

Ajoutées avec les maquettes (parcours E à I). Demander une visite ou déposer une pièce demande un compte ; consulter les créneaux est public.

**Réglages du site**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/companies/:companyId/sites/:siteId/visit-settings` | OWNER, MANAGER, PARTNER | Réglages des visites du site |
| PUT | `/companies/:companyId/sites/:siteId/visit-settings` | OWNER, MANAGER | Active ou désactive les visites ; jours (1 = lundi), jusqu'à 3 plages en heure de Paris, durée (15, 20 ou 30 min), délai minimum en heures, confirmation manuelle, consignes. Activées : au moins un jour et une plage. Sans réglage, les visites sont désactivées. La page publique du site dit si elles sont proposées (`visits`) |
| GET | `/companies/:companyId/sites/:siteId/document-requirements` | OWNER, MANAGER, PARTNER | Documents demandés aux candidats |
| PUT | `/companies/:companyId/sites/:siteId/document-requirements` | OWNER, MANAGER | Remplace la liste : justificatif de domicile, attestation d'assurance, Kbis, chacun exigé avant la décision (`isRequired`) ou attendu avant l'entrée (pièce d'identité toujours exigée ; RIB refusé pendant la bêta). La page publique du site donne la liste (`documents`) |

**Visites**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/public/sites/:publicSlug/visit-slots` | PUBLIC | Créneaux libres des 14 prochains jours : plages découpées à la durée d'une visite, après le délai minimum, sans les créneaux pris ou proposés (un visiteur par créneau). 404 `VISITS_DISABLED` si les visites sont désactivées |
| POST | `/public/sites/:publicSlug/visits` | Connecté | Demande une visite sur un créneau libre, avec un box d'intérêt et un message facultatifs. TO_CONFIRM, ou CONFIRMED d'office si le site ne confirme pas. Créneau pris ou hors grille : 409 `SLOT_UNAVAILABLE` ; une visite déjà prévue sur ce site : 409 `VISIT_ALREADY_PLANNED`. Emails au propriétaire et au gestionnaire, et au visiteur |
| GET | `/me/visits` | Connecté | Visites demandées par l'utilisateur : à venir et des 30 derniers jours. Une visite terminée se lit PAST |
| POST | `/me/visits/:visitId/accept-slot` | Connecté | Accepte le créneau proposé par le propriétaire : la visite y passe, CONFIRMED. Email au propriétaire |
| POST | `/me/visits/:visitId/cancel` | Connecté | Annule sa visite, avec un message facultatif. Visite passée ou annulée : 409 `VISIT_NOT_OPEN` |
| GET | `/companies/:companyId/visits` | OWNER, MANAGER, PARTNER | Visites de la société : à venir et des 30 derniers jours (quelques dizaines au plus : le filtre se fait dans la page) |
| POST | `/companies/:companyId/visits/:visitId/confirm` | OWNER, MANAGER | Confirme une visite TO_CONFIRM ; le visiteur reçoit l'adresse et les consignes |
| POST | `/companies/:companyId/visits/:visitId/propose-slot` | OWNER, MANAGER | Propose un autre créneau à venir, libre, de la même durée, avec un message ; la visite passe en RESCHEDULED jusqu'à la réponse du visiteur |
| POST | `/companies/:companyId/visits/:visitId/cancel` | OWNER, MANAGER | Annule la visite, avec un message ; l'email au visiteur propose de reprendre un créneau. Exemples : `docs/exemples/visites` |

**Demande côté candidat**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| GET | `/me/applications` | Connecté | Ses demandes et leur suivi : box et site, société et contact du propriétaire, paiement choisi, expiration ; une fois acceptée, le bail (début, loyer, référence, signature) ; IBAN pour un virement ; code d'accès une fois le bail actif et un premier paiement reçu |
| POST | `/me/applications/:applicationId/cancel` | Connecté | Annule sa demande ; le box redevient libre |
| POST | `/me/applications/:applicationId/documents` | Connecté | Dépose ou remplace une pièce (corps : le fichier ; `?type=…&validUntil=AAAA-MM-JJ&consent=1`). Accord RGPD exigé au premier dépôt (`CONSENT_REQUIRED`) ; date de validité exigée pour la pièce d'identité, refusée si passée (`DOCUMENT_EXPIRED`) ; pièce non demandée par le site (`DOCUMENT_NOT_ASKED`) ; pièce déjà validée (`DOCUMENT_ALREADY_VALIDATED`). Une pièce redemandée passe en FULFILLED. La photo floue est arrêtée dans le navigateur, avant l'envoi |
| DELETE | `/me/applications/:applicationId/documents/:documentId` | Connecté | Retire une pièce pas encore validée |
| POST | `/me/applications/:applicationId/sign` | Connecté | Signature du bail : simulée pendant la bêta (nom de la fiche et case « J'ai lu le bail », gardés avec la date, mode `SIMULATED`), réelle en phase 3 via le prestataire de signature. Demande non acceptée : 409 `APPLICATION_NOT_ACCEPTED` ; déjà signé : 409 `LEASE_NOT_DRAFT`. Email au propriétaire et au gestionnaire |

**Vérification des pièces côté propriétaire**

| Méthode | Route | Rôles | Effet |
| --- | --- | --- | --- |
| POST | `/companies/:companyId/documents/:documentId/validate` | OWNER, MANAGER | Valide une pièce d'une demande en attente ou acceptée, ou un document déposé par le locataire |
| POST | `/companies/:companyId/documents/:documentId/reject` | OWNER, MANAGER | Refuse un document déposé par le locataire, avec un message facultatif ; il est prévenu par email |
| POST | `/companies/:companyId/applications/:applicationId/document-requests` | OWNER, MANAGER | Redemande une pièce : type, motif (illisible, expirée, mauvais document, autre), message ; délai de 7 jours. La pièce déposée passe en REJECTED ; le candidat reçoit un email avec le lien vers ses pièces. Le détail d'une demande donne les pièces demandées (`askedDocuments`) et redemandées (`documentRequests`) |

La route d'acceptation d'une demande répond 409 tant qu'une pièce n'est pas validée.

## Webhooks et tâches planifiées

**Webhooks entrants** : appelés par des services externes, jamais par l'app. Chaque appel est vérifié par sa signature et traité une seule fois, même s'il arrive deux fois.

| Route | Appelé par | Effet | Phase |
| --- | --- | --- | --- |
| `POST /webhooks/inbound-email` | Service d'emails | Enregistre l'email reçu sur l'adresse d'une société et le rattache au locataire et au box d'après l'expéditeur (le box s'il n'en loue qu'un). Corps : `messageId`, `from`, `to`, `subject`, `text`, `attachments` (10 au plus : `filename`, `contentType`, `content` en base64, 25 Mo pour l'email) ; un même `messageId` n'est rangé qu'une fois. Les PDF et les photos de 10 Mo au plus sont gardés, chiffrés, comme documents rangés avec l'email ; les autres sont nommés dans `droppedAttachments`. Vérifié par un secret partagé (en-tête `x-loumybox-secret`, `INBOUND_WEBHOOK_SECRET`) en attendant la signature du service choisi ; fermé en production sans secret. 202, ou 404 si aucune société n'a l'adresse | 2 |
| `POST /webhooks/payments` | Stripe ou GoCardless | Confirme un prélèvement ou un paiement en ligne et met à jour l'échéance | 3 |
| `POST /webhooks/signature` | Service de signature | Marque le bail comme signé et l'active | 3 |

**Tâches planifiées** : lancées par l'API elle-même, à l'heure de Paris.

| Tâche | Quand | Effet |
| --- | --- | --- |
| Création des échéances | Le 1er du mois, 6 h | Une échéance de loyer par bail actif, sans doublon |
| Passage en retard | Chaque jour, 7 h | Les échéances dépassées et non soldées passent en LATE |
| Relances | Chaque jour, 9 h | Relances de niveau 1, 2 et 3 à 5, 15 et 30 jours de retard |
| Expiration des demandes | Chaque jour, 3 h | Demandes sans décision depuis 7 jours passent en EXPIRED ; box remis en libre |
| Fin des baux | Chaque jour, 3 h | Baux arrivés à leur date de fin passent en ENDED ; box remis en libre |
| Nettoyage RGPD | Chaque jour, 4 h | Suppression des documents dont la date `deleteAfter` est passée |
| Invitations expirées | Chaque jour, 4 h | Suppression des invitations de plus de 7 jours |

| Tâche ajoutée | Quand | Effet |
| --- | --- | --- |
| Expiration des pièces redemandées | Chaque jour, 3 h | Demande de pièce sans réponse depuis 7 jours : passe en EXPIRED, la demande de location est annulée, le box redevient libre |
| Rappel de visite | Chaque jour, 18 h | Rappel par email (la notification viendra avec l'application mobile) pour les visites confirmées du lendemain, une seule fois (pas de SMS en V1) |
| Visites passées | Chaque jour, 1 h | Visites terminées : passent en PAST. Les routes lisent déjà PAST une visite terminée entre deux passages |

La règle de nettoyage RGPD applique les nouvelles durées : 3 mois après la fin du bail, 30 jours après une demande refusée, annulée ou expirée.

Les routes de la phase 3 (paiement en ligne, signature) sont listées pour garder la structure ; elles ne sont pas développées en phase 2.
