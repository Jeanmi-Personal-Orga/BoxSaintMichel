# W13 — Tests de bout en bout des parcours web

Branche `feat/w13-tests-bout-en-bout`. Ticket #76. Équivalent web de D2 (#42), qui reste ouvert pour le mobile.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Les parcours clés (propriétaire, candidat, locataire) passent dans un vrai navigateur, à chaque PR | Trois parcours Playwright dans Chromium, joués par le job `compose` de la CI sur la stack Docker, à chaque pull request. |

- **Paquet `e2e`** (nouveau workspace) : `@playwright/test`, configuration, préparation des données par l'API et lecture des emails dans Mailpit (`tests/outils.ts`).
- **Parcours** :
  - **propriétaire** : inscription, prise en main, bail d'un nouveau locataire, activation, dépôt de garantie reçu ;
  - **candidat** : demande sur la page publique, compte, pièce d'identité ; acceptation par le propriétaire ; signature du bail ;
  - **locataire** : invitation par le propriétaire, accès créé depuis l'email, code d'accès, quittance téléchargée et rangée dans ses documents.
- **Isolation** : chaque parcours crée ses comptes et sa société. Ils tournent en parallèle et se relancent sans nettoyage.
- **Compilation** : `global-setup.ts` visite chaque page avant les parcours, pour que le site de développement les ait compilées.
- **CI** : Chromium installé, `npm run e2e`, rapport et traces joints au job en cas d'échec ; une nouvelle tentative en CI.
- **Images Docker** : le `package.json` du nouveau workspace y est copié, sinon `npm ci` échouait.
- **Documentation** : README (commande `npm run e2e`) ; charte technique : les parcours tournent à chaque PR, et non plus avant chaque fin de phase.

## Vérifications

- **Les trois parcours** passent ensemble en 1 min 40 environ en local ; chacun seul passe en 16 à 30 secondes, pages déjà compilées.
- **Lint, types et Prettier** propres.
- **Images** : elles se construisent avec le nouveau workspace.

## Ce que les parcours ont appris

- **Prise en main** : le premier box ajouté ouvre directement l'étape « Vos associés ».
- **Formulaires** : le bouton de connexion et celui d'inscription restent inactifs tant que React n'est pas chargé. Les parcours l'attendent avant de remplir.
- **Box du site** : un box s'ouvre dans un panneau, puis « Ouvrir la fiche ».

## Captures

| | |
| --- | --- |
| ![Rapport](W13/1-rapport.png) | ![Propriétaire](W13/2-proprietaire.png) |
| Rapport Playwright : 3 parcours réussis | Propriétaire, étape par étape |
| ![Candidat](W13/3-candidat.png) | ![Locataire](W13/4-locataire.png) |
| Candidat | Locataire |

## Exemples

`docs/exemples/tests-bout-en-bout` : README (lancer, en CI) et sortie réelle d'un passage.

## Points ouverts

- **Base locale** : en local, les parcours écrivent dans la base de démonstration, avec des comptes `…@e2e.loumybox.fr` qui s'accumulent. Les comptes de démo ne sont pas touchés. `docker compose down -v` repart d'une base vide.
- **Mobile** : D2 (#42) reste à faire pour l'app mobile.
- **Navigateurs** : Chromium seulement. Firefox, Safari et les tailles téléphone pourront s'ajouter comme projets Playwright.
- **Paiement et signature en ligne** : pas encore dans les parcours, faute de service branché (phase 3).
