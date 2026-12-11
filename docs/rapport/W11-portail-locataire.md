# W11 — Portail locataire

Branche `feat/w11-portail-locataire`. Ticket #74. Équivalent web de L1 à L4 (#37 à #40) et V8 (#51). Maquettes « Mobile / C / 09 – Portail locataire » et « Mobile / Navigation / 02 à 04 » (paiements, documents, compte), adaptées à l'écran large : pas de maquette web du portail.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Invitation et connexion du locataire | Bouton « Inviter à son espace » sur la fiche du locataire. Email « [Société] vous invite sur Loumybox » (objet de la charte), lien valable 7 jours. Page du lien lisible sans compte : « Créer mon accès » avec l'adresse déjà remplie, ou « J'ai déjà un compte », puis « Ouvrir mon espace locataire ». |
| Mon box : bail et code d'accès | `/espace` devient le portail dès qu'un bail est actif : code d'accès, prochain loyer et comment le payer, bail et documents. |
| Paiements et quittances ; documents ; contact du propriétaire | Onglets « Paiements » (mode de paiement, historique, quittance ou reçu à télécharger), « Documents » et « Compte » (téléphone, mode de paiement, « Contacter le propriétaire », déconnexion). Carte « Votre propriétaire » avec « Écrire au propriétaire ». |
| « Mes box » et « Louer un autre box » | Carte « Mes box » : chaque bail, celui ouvert en premier, et « Louer un autre box » vers la page publique du site. |

### API

- **Modèle** : `TenantInvitation` (jeton haché, expiration, acceptation), migration `20261212090000_tenant_invitations`. Les invitations des membres ne connaissent pas le rôle locataire : un modèle à part évite de mélanger les deux.
- **Routes** (`routes/tenant-portal.ts`) :
  - `POST /companies/:id/tenants/:id/invite` ;
  - `GET /tenant-invitations/:token` (public) et `POST …/accept` ;
  - `GET /tenant/leases`, `/tenant/leases/:id`, `/tenant/payments`, `/tenant/payments/:id/receipt`, `/tenant/documents`, `/tenant/documents/:id/file` ;
  - `PATCH /tenant/profile`, `POST /tenant/messages`.
- **Fiche locataire** : `portal` (`LINKED`, `INVITED`, `NONE`) et `portalInvitedAt`.
- **Codes d'erreur** : `TENANT_ALREADY_LINKED`, `TENANT_NOT_LINKED`.
- **Emails** (`emails/portal.ts`) : invitation, et message du locataire avec réponse vers lui.
- **Tests** : `tenant-portal.db.test.ts`, 6 tests :
  - invitation et page publique, seul l'invité accepte et une seule fois ;
  - baux de plusieurs sociétés, jamais ceux d'un autre ;
  - code après le premier paiement ;
  - quittance ;
  - documents sans les photos ;
  - profil, message rangé et envoyé.

### Site web

- **Pages** : `/invitation-locataire/[token]`, `/espace` (portail), `/espace/paiements`, `/espace/documents`, `/espace/compte`.
- **Composants** : `components/portal/*` (cartes, page, message au propriétaire), `components/tenants/portal-invite.tsx`.
- **Règles d'affichage** : `lib/portal.ts`, testé (bail ouvert, « À venir » ou « À payer », comment payer, IBAN masqué).
- **En-tête** : avec un bail actif, onglets « Mon box », « Paiements », « Documents », « Compte », sur une seconde ligne au téléphone.
- **Retour après connexion** : `/invitation-locataire/…` est accepté ; la création de compte reprend l'adresse de l'invitation.

## Vérifications

- **Tests** : 210 tests en base, 87 tests unitaires API, 60 tests web, 16 tests du paquet partagé. Lint, types et Prettier propres.
- **Parcours dans Chromium**, sans erreur :
  - le propriétaire invite Thomas Leroy ;
  - l'email arrive dans Mailpit ;
  - Thomas crée son accès depuis le lien et ouvre son espace ;
  - il télécharge une quittance, qui apparaît dans « Documents » ;
  - il enregistre son téléphone ;
  - il écrit au propriétaire, qui reçoit l'email ;
  - vue téléphone.
- **Base de démonstration** remise en état :
  - compte de test, invitation et message supprimés ;
  - fiche détachée ;
  - quittances émises et fichiers supprimés, compteur de quittances remis à 1 ;
  - code d'A03 effacé.

## Captures

| | |
| --- | --- |
| ![Inviter](W11/1-inviter.png) | ![Invitation](W11/2-invitation.png) |
| Fiche du locataire, invitation envoyée | Page du lien, sans compte |
| ![Mon box](W11/3-mon-box.png) | ![Paiements](W11/4-paiements.png) |
| Mon box | Paiements et quittances |
| ![Documents](W11/5-documents.png) | ![Compte](W11/6-compte.png) |
| Documents | Compte |
| ![Message](W11/7-message.png) | ![Téléphone](W11/8-mobile.png) |
| Écrire au propriétaire | Mon box au téléphone |

## Exemples

`docs/exemples/portail-locataire` : 2 emails, 5 réponses réelles de l'API, une quittance en PDF et un README.

## Points ouverts

- **Déposer un document** : la maquette « Documents » propose « Déposer un document » (attestation d'assurance) au locataire. Il n'existe pas encore de dépôt hors demande de location. À faire avec la vérification des attestations.
- **Donner congé** et **Notifications** (maquette « Compte ») : pas de préavis en ligne ni de réglages de notifications pour l'instant.
- **Horaires d'accès** : la maquette affiche « 7j/7 · 6h – 22h » sous le code. Le site n'a pas d'horaires en base : la carte affiche son adresse.
- **Données de démonstration** : l'adresse du site « Les Box du Moulin » est restée « [figma] Adresse du site », et aucun box n'a de code d'accès.
- **Toujours ouvert depuis W9** : pas d'email avec le code d'accès, ni de bail en PDF.
