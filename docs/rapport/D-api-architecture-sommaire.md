# #8 et #9 — api.md, architecture.md et sommaire

Branche `docs/depot-api-architecture`. Tickets #8 et #9.

## Ce qui a été fait

| Ticket | Critère | Fait |
| --- | --- | --- |
| #8 | `api.md` et `architecture.md` résument la stack, les routes et les droits, et renvoient aux documents complets | Les deux fichiers sont à la racine et reliés depuis le README. Ils renvoient à la spécification de l'API, à la charte technique, au modèle de données et au document Paiements. |
| #9 | Le sommaire reflète l'état réel ; les documents manquants sont ajoutés ou retirés | Le sommaire est réécrit au 11 décembre 2026 (voir le détail plus bas). |

- **`api.md`** :
  - conventions, règles de droits et codes d'erreur ;
  - les 100 routes, relevées dans le code avec leurs droits (`config.access`), rangées par domaine ;
  - le webhook des emails reçus et les tâches planifiées ;
  - les écarts avec la spécification ;
  - une section « Essayer ».
- **`architecture.md`** :
  - la stack réellement installée et le plan du dépôt ;
  - le parcours d'une requête (cookies, relais `/api/proxy`, droits, validation, transaction, effets) ;
  - les tâches quotidiennes, la sécurité, les environnements et la CI.
- **Sommaire** :
  - chaque document est relié par un lien qui marche, et les maquettes Figma sont ajoutées ;
  - les maquettes sont faites ; un tableau d'avancement par bloc de tâches est ajouté ;
  - les tâches restantes renvoient à leur ticket ;
  - les documents légaux, les devis et les factures sortent de la liste des documents du dépôt, avec une mention de ce qu'ils deviennent.

## Comparaison du code et de la spécification

Le relevé des routes a été comparé à la spécification de l'API (101 routes contre 100 dans le code) :

- **`PATCH /me` manque** : on ne peut pas modifier son profil de propriétaire (nom, téléphone, mot de passe), car la page « Mon compte » est en lecture seule. C'est ajouté au « Reste à faire » du sommaire.
- **Phase 3** : la lecture du RIB et les webhooks de paiement et de signature ne sont pas écrits, comme prévu.
- **Spécification corrigée** : la ligne du dépôt de pièce par une route publique, remplacée par `POST /me/applications/:applicationId/documents` (W9), est mise à jour, et `GET /health` y est ajoutée.

Le PDF du sommaire (`docs/Loumybox — Sommaire et contrôle avant développement.pdf`) n'est pas régénéré. La version à jour est le fichier `.md`.

## Exemples

`docs/exemples/api` contient des réponses réelles de l'API sur la base de démo : `health.json`, `page-publique.json` et `me.json`. `droits.txt` montre les droits en pratique :

- associée de CFVSCI : 200 en lecture, 403 en écriture ;
- locataire sur une route de société : 404 ;
- sans jeton : 401 ;
- données invalides : 400.
