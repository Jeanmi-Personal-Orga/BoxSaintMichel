# W9 (3/3) — Visites : demande, confirmation, autre créneau, annulation

Branche `feat/w9-visites`, après W9 1/3 (#89) et 2/3 (#90). Ticket #72, troisième critère : « Demande, confirmation et annulation de visite ». Équivalent web de V6 (#49). Maquettes « Web / F / 01 à 03 » et « Web / G / 01 à 04 ».

## Ce qui a été fait

### Site web

| Page | Comportement |
| --- | --- |
| Page publique du site | Bouton « Demander une visite » sous le titre, seulement si le site propose des visites. La fenêtre (F / 02) montre les jours et les heures libres, un box facultatif, et crée le compte sur place (ou propose de se connecter). Ensuite (F / 03) : « Demande de visite envoyée » ou « Visite confirmée », avec date, heure, lieu et consignes. |
| Site (propriétaire) | Section « Visites » (G / 03 et G / 04) : proposer des visites, confirmer soi-même, jours, matin, après-midi, durée (15, 20, 30 min), délai minimum, consignes envoyées au visiteur. |
| Demandes et visites | La page « Demandes » devient « Demandes et visites » (G / 01). Onglet « Visites » : visiteur, créneau, site, box, statut ; les visites passées restent 30 jours. La fiche d'une visite (G / 02) : date, heure, box qui l'intéresse, rappel, message ; « Confirmer la visite », « Proposer un autre créneau » (jour, heure, message), « Annuler la visite » (message). |
| `/espace` | Carte « Vos visites » : créneau et adresse ; « Accepter ce créneau » quand le propriétaire en propose un autre ; « Annuler la visite ». Visible aussi sans demande de location. |

Les heures suivent la charte (« 10 h », « 14 h 30 ») et non les maquettes (« 10h00 »), comme la charte le prévoit.

### API

- **Réglages** : `GET` et `PUT /companies/:id/sites/:id/visit-settings`. Sans réglage, les visites sont désactivées. La page publique du site dit si elles sont proposées (`visits`).
- **Créneaux** : `GET /public/sites/:slug/visit-slots`, les 14 prochains jours, en heure de Paris. 404 `VISITS_DISABLED` si les visites sont désactivées.
- **Demande** : `POST /public/sites/:slug/visits` (compte exigé). Le créneau est revérifié dans une transaction sérialisable. Une seule visite prévue par visiteur et par site.
- **Visiteur** : `GET /me/visits`, `POST /me/visits/:id/accept-slot`, `POST /me/visits/:id/cancel`.
- **Propriétaire et gestionnaire** : `GET /companies/:id/visits`, `POST …/visits/:id/confirm`, `…/propose-slot`, `…/cancel`. L'associé voit les visites sans pouvoir agir.
- **Emails** (objets de la charte) : demande (propriétaire et gestionnaire), demande envoyée (visiteur), confirmée, autre créneau proposé, créneau accepté, annulée (l'autre partie), rappel la veille.
- **Tâches** : rappel des visites confirmées du lendemain à 18 h, une seule fois ; visites terminées passées en PAST à 1 h.
- **Nouveaux codes d'erreur** : `VISITS_DISABLED`, `SLOT_UNAVAILABLE`, `VISIT_ALREADY_PLANNED`, `VISIT_NOT_OPEN`.
- Pas de migration : les tables `SiteVisitSettings` et `Visit` existaient depuis le modèle de données.

## Vérifications

- **Tests API (base)** : `visits.db.test.ts`, 6 tests.
  - Réglages : désactivés par défaut, associé refusé, réglage invalide.
  - Demande, avec créneau hors grille, déjà prévue et pris par un autre.
  - Confirmation, autre créneau puis acceptation, annulation par le visiteur, confirmation d'office.
  - Rappel une seule fois et passage en PAST.
- **Suite complète** : 203 tests en base, 87 tests unitaires API (dont les créneaux et l'heure d'été), 55 tests web, 16 tests du paquet partagé. Lint, types et Prettier propres.
- **Parcours dans Chromium**, sans erreur :
  - Le propriétaire règle les visites.
  - Un visiteur crée son compte et demande une visite.
  - Le propriétaire propose un autre créneau, que le visiteur accepte depuis son espace.
  - La visite apparaît confirmée côté propriétaire, puis le visiteur l'annule.
- **Base de démonstration** remise en état après les essais : réglages d'origine, comptes de test supprimés.

## Captures

| | |
| --- | --- |
| ![Réglages](W9/visites-1-reglages-visites.png) | ![Demander une visite](W9/visites-2-demander-une-visite.png) |
| Section « Visites » du site | Fenêtre « Demander une visite » |
| ![Demande envoyée](W9/visites-3-visite-demandee.png) | ![À confirmer](W9/visites-4-visite-a-confirmer.png) |
| Demande de visite envoyée | Fiche d'une visite à confirmer |
| ![Autre créneau](W9/visites-5-autre-creneau-propose.png) | ![Espace](W9/visites-6-espace-creneau-propose.png) |
| Autre créneau proposé | Le visiteur voit le créneau proposé |
| ![Confirmée](W9/visites-7-espace-visite-confirmee.png) | ![Liste](W9/visites-8-liste-des-visites.png) |
| Créneau accepté | Liste des visites |

## Exemples

`docs/exemples/visites` contient :

- 16 réponses réelles de l'API ;
- 8 emails capturés dans Mailpit ;
- un README avec les pages et les règles.

## Points ouverts

- **Notification du rappel** : la charte prévoit un email et une notification. Seul l'email part ; la notification viendra avec l'application mobile (V6).
- **« Visites par créneau »** : ce réglage figure sur la maquette G / 03, mais la base ne le prévoit pas. La règle reste un visiteur par créneau.
- **Mode de location** : le bloc « Mode de location » de la maquette G / 03 n'est pas repris ici. Il se règle déjà dans la fiche du site.
- **Créneau proposé** : le propriétaire le saisit librement (jour et heure). Il doit être à venir et libre, mais peut sortir des plages habituelles.
- **Champs horaires** : le navigateur les affiche selon sa langue ; un navigateur réglé en anglais affiche « AM/PM ».
- **Points restés ouverts depuis W9 1/3 et 2/3** :
  - Une pièce redemandée ne prolonge pas la demande.
  - Une pièce exigée jamais envoyée ne bloque pas l'acceptation.
  - Pas encore d'email avec le code d'accès, ni de bail en PDF.
