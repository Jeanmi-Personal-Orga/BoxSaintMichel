# W12 — Emails rangés

Branche `feat/w12-emails-ranges`. Ticket #75. Équivalent web de la partie emails d'O7 (#36). Maquette « Web / Navigation / 02 – Documents et emails ».

Le ticket dépend d'E1 à E3 (#24 à #26). W12 en fait la partie dont la page a besoin :

- **E2** : réception sur l'adresse dédiée et rangement, par une route prête à brancher sur le service d'emails ;
- **E3** : consultation des emails.

Le choix du service d'envoi et de réception en production (E1) reste ouvert.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Emails reçus et envoyés, filtrables par box et locataire | Page « Documents et emails » : adresse dédiée, coffre-fort par site et box, liste filtrable (sens, box, site, locataire, à ranger, recherche), lecture, rangement à la main, réponse et nouvel email au locataire. Boutons « Emails » sur les fiches du box et du locataire. |

### API

- **Routes** (`routes/emails.ts`) :
  - `GET /companies/:id/emails` (filtres et pages de 50), `GET …/emails/:id`, `PATCH …/emails/:id` (ranger) ;
  - `POST …/emails` (écrire à un locataire) ;
  - `GET /companies/:id/vault` (coffre-fort) ;
  - `POST /webhooks/inbound-email` (réception).
- **Réception** :
  - secret partagé `INBOUND_WEBHOOK_SECRET` (fermée en production sans lui) ;
  - rangement d'après l'expéditeur ;
  - un même `messageId` rangé une seule fois : nouvelle colonne `externalId`, migration `20261212100000_email_external_id`.
- **Emails envoyés rangés** (`emails/store.ts`, `sendToTenant`) :
  - quittances, relances, réponses aux demandes, invitation à l'espace locataire ;
  - l'email est rangé une fois parti : un échec d'envoi ne laisse pas de trace trompeuse, un échec du rangement n'empêche pas l'envoi.
- **Adresse dédiée** : chaque nouvelle société reçoit la sienne (« sci-loumie@loumybox.fr »), domaine `INBOUND_EMAIL_DOMAIN`.
- **Seed** : trois emails reçus par ABCSCI, comme sur la maquette. Deux sont rangés, un est à ranger.
- **Tests** : `emails.db.test.ts`, 8 tests :
  - secret, adresse inconnue, doublon ;
  - rangement automatique ;
  - filtres et droits ;
  - rangement à la main ;
  - email au locataire ;
  - quittance rangée ;
  - coffre-fort ;
  - adresse d'une nouvelle société.
  - Le test du seed vérifie aussi les emails.

### Site web

- **Page** : `app/gestion/[companyId]/documents/page.tsx`.
- **Composants** : `components/emails/*` (coffre-fort, liste, fiche d'un email, rédaction).
- **Règles d'affichage** : `lib/emails.ts`, testé.
- **Requêtes** : `useEmails` (pages successives), `useEmail`, `useVault`.

## Vérifications

- **Tests** : 218 tests en base, 87 tests unitaires API, 63 tests web, 16 tests du paquet partagé. Lint, types et Prettier propres.
- **Parcours dans Chromium**, sans erreur :
  - réception de 4 emails par la route du service ;
  - la page ;
  - « Les ranger » et rangement de l'email inconnu dans le box A03 ;
  - coffre-fort sur A03 ;
  - réponse à Thomas, reçue dans Mailpit ;
  - filtre « Envoyés » ;
  - bouton « Emails » de la fiche locataire.
- **Base de démonstration** : restent les trois emails du seed. L'email de test et la réponse sont supprimés.

## Captures

| | |
| --- | --- |
| ![Documents et emails](W12/1-documents-et-emails.png) | ![Ranger](W12/2-ranger.png) |
| La page (maquette Navigation / 02) | Ranger un email d'une adresse inconnue |
| ![Box A03](W12/3-box-a03.png) | ![Répondre](W12/4-repondre.png) |
| Coffre-fort : box A03 | Répondre au locataire |
| ![Envoyés](W12/5-envoyes.png) | ![Locataire](W12/6-locataire.png) |
| Filtre « Envoyés » | Depuis la fiche du locataire |

## Exemples

`docs/exemples/emails-ranges` : 6 réponses réelles de l'API, l'email de réponse et un README.

## Points ouverts

- **Service d'emails** (E1, #24) : en production, il faut choisir le service, le brancher sur la réception et remplacer le secret partagé par sa signature. En local, Mailpit ne fait que l'envoi : la réception se teste par la route.
- **Pièces jointes** : pas conservées pour l'instant (la maquette affiche « 1 pièce jointe »). Il faudra les enregistrer comme documents du box.
- **Ranger dans un site** : la maquette range l'avis de l'assureur dans « Les Box du Moulin ». Un email ne se range que dans un box ou chez un locataire : celui-ci reste « à ranger ».
- **Boutons « Importer » et « Ajouter un document »** de la maquette : les documents s'ajoutent toujours depuis la fiche du box ou du site, ouverte depuis le coffre-fort.
- **Emails des visites** : non rangés, le visiteur n'est pas encore un locataire.
