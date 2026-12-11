# W10 — Vérification des pièces et réglages par site

Branche `feat/w10-verification-reglages`. Ticket #73. Équivalent web de V2 (#45), V4 (#47) et V5 (#48). Maquettes « Web / G / 01, 03 et 04 ».

Une bonne partie du ticket a été faite pendant W9 :

- les pièces demandées par site, la validation et la pièce redemandée (W9 2/3, #90) ;
- les réglages des visites (W9 3/3, #91).

W10 ferme ce qui manquait encore à ses critères.

## Ce qui a été fait

| Critère | Ce qui manquait | Fait |
| --- | --- | --- |
| Validation d'une pièce et nouvelle pièce demandée | « Pas d'acceptation sans pièces validées » : une pièce exigée jamais envoyée ne bloquait pas l'acceptation (point ouvert de W9). | L'API refuse d'accepter tant qu'une pièce exigée manque (409 `DOCUMENTS_MISSING`). La fiche de la demande dit ce qui manque et grise « Accepter la demande ». |
| Documents demandés par site | Le RIB n'était qu'une phrase. | Ligne « RIB » avec un interrupteur verrouillé : « Indisponible pendant la bêta ». |
| Réglages des visites par site | Les réglages étaient une section de la fiche du site, sans aperçu. | Page « Location et visites » comme sur les maquettes G / 03 et G / 04 (détail ci-dessous). |

La page « Location et visites » réunit :

- le mode de location et les visites, avec un seul « Enregistrer » et un « Annuler » ;
- l'aperçu « Ce que voit le futur locataire » ;
- le message « Vous pouvez réactiver les visites à tout moment, sans perdre vos réglages ».

La fiche du site y renvoie, ainsi que le bouton « Régler les visites » de l'onglet « Visites » (maquette G / 01).

### API

- **Acceptation d'une demande** : les refus arrivent dans cet ordre :
  1. demande close ou expirée (`APPLICATION_NOT_PENDING`) ;
  2. pièce exigée manquante (`DOCUMENTS_MISSING`, nouveau code) ;
  3. pièce à vérifier (`DOCUMENTS_NOT_VALIDATED`).
- **Spécification** : la ligne de `…/accept` est mise à jour.
- **Tests** : nouveau test « refuse d'accepter tant qu'une pièce exigée manque ». Les tests qui acceptent une demande lui donnent d'abord une pièce d'identité validée (`addValidatedId` dans `test-utils.ts`).

## Vérifications

- **Tests** : 204 tests en base, 87 tests unitaires API, 57 tests web (dont `application-decision`), 16 tests du paquet partagé. Lint, types et Prettier propres.
- **Parcours dans Chromium**, sans erreur :
  - RIB verrouillé ;
  - visites désactivées puis la page publique sans visite ;
  - visites réactivées avec leurs réglages ;
  - aperçu du mode de location et « Annuler » ;
  - demande sans pièce d'identité, avec « Accepter » bloqué ;
  - pièce envoyée, redemandée, renvoyée et validée ;
  - demande acceptée.
- **Base de démonstration** remise en état, avec les fichiers de test supprimés.

## Captures

| | |
| --- | --- |
| ![Pièces demandées](W10/1-pieces-demandees.png) | ![Location et visites](W10/2-location-et-visites.png) |
| RIB verrouillé | Location et visites (G / 03) |
| ![Visites désactivées](W10/3-visites-desactivees.png) | ![Pièce manquante](W10/4-piece-manquante.png) |
| Visites désactivées (G / 04) | « Il manque : pièce d'identité » |
| ![Pièce à vérifier](W10/5-piece-a-verifier.png) | ![Prêt à accepter](W10/6-pret-a-accepter.png) |
| Nouvelle pièce à vérifier | Pièce validée, « Accepter » possible |

## Exemples

`docs/exemples/verification-reglages` : 7 réponses réelles de l'API et un README.

## Points ouverts

- **Demande de démonstration** : celle de Lucas Moreau (B18) n'a pas de pièce d'identité. Elle affiche donc « Il manque : pièce d'identité » et ne peut pas être acceptée tant que Lucas ne l'a pas envoyée depuis son espace. C'est voulu.
- **Délai de réponse** : la maquette annonce « sous 48 h » pour la demande à valider. L'application garde son délai réel de 7 jours.
- **Notifications** : la maquette parle de demandes de visite reçues « sur votre téléphone ». La page dit « et par email » tant que l'application mobile n'existe pas.
- **Toujours ouvert depuis W9** :
  - une pièce redemandée ne prolonge pas la demande ;
  - pas encore d'email avec le code d'accès, ni de bail en PDF ;
  - le réglage « Visites par créneau » n'est pas prévu en base.
