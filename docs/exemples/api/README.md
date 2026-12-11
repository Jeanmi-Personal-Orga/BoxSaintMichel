# Exemples d'appels à l'API

Réponses réelles de l'API de développement, relevées le 11 décembre 2026 sur la base de démo (`npm run db:seed`). Les routes et les droits sont résumés dans [`api.md`](../../../api.md).

| Fichier | Appel |
| --- | --- |
| [`health.json`](health.json) | `GET /health` : état de l'API et de la base |
| [`page-publique.json`](page-publique.json) | `GET /public/sites/box-saint-michel` : page publique, sans connexion |
| [`me.json`](me.json) | `GET /me` de Claire Martin : propriétaire d'ABCSCI, associée de CFVSCI |
| [`droits.txt`](droits.txt) | Les droits en pratique (voir ci-dessous) |

Ce que montre `droits.txt` :

- **Associée** : elle lit les sites de CFVSCI (200), mais ne peut pas en créer (403).
- **Locataire** : sur une route de société, il reçoit 404, ce qui ne révèle pas que la société existe.
- **Sans jeton** : 401.
- **Données invalides** : 400, avec le détail.
- **Portail locataire** : il ne montre que les baux du locataire.

Pour rejouer ces appels, voir la section « Essayer » de `api.md`.
