# Vérification des pièces et réglages par site

Réponses réelles de l'API locale, le 11 décembre 2026, sur le site de démonstration « Box Saint-Michel » (CFVSCI). Elles complètent `docs/exemples/pieces-candidat` (dépôt, validation, pièce redemandée) et `docs/exemples/visites` (réglages et parcours des visites).

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`api/1-rib-refuse.json`](api/1-rib-refuse.json) | Demander le RIB : 400, aucune donnée bancaire pendant la bêta. |
| [`api/2-visites-desactivees.json`](api/2-visites-desactivees.json) | `PUT …/visit-settings` avec `isEnabled: false` : jours, plages et durée sont gardés pour une réactivation. |
| [`api/2b-page-publique.json`](api/2b-page-publique.json) | La page publique ne propose plus de visite (`visits: false`). |
| [`api/3-mode-de-location.json`](api/3-mode-de-location.json) | `PATCH /companies/:id/sites/:id` avec le seul `rentalMode`, comme l'enregistre « Location et visites ». |
| [`api/4-acceptation-piece-manquante.json`](api/4-acceptation-piece-manquante.json) | Accepter sans pièce d'identité : 409 `DOCUMENTS_MISSING`. |
| [`api/5-acceptation-piece-a-verifier.json`](api/5-acceptation-piece-a-verifier.json) | Pièce reçue mais pas validée : 409 `DOCUMENTS_NOT_VALIDATED`. |
| [`api/6-acceptation.json`](api/6-acceptation.json) | Pièce validée : la demande est acceptée, bail brouillon. |

## Les pages

| Adresse | Rôle |
| --- | --- |
| `/gestion/<société>/sites/<site>` | « Pièces demandées aux candidats » : pièce d'identité toujours exigée, justificatif, assurance et Kbis au choix, RIB verrouillé pendant la bêta. Carte « Location et visites ». |
| `/gestion/<société>/sites/<site>/location` | « Location et visites » (maquettes G / 03 et G / 04) : mode de location, visites, ce que voit le futur locataire, Annuler et Enregistrer. |
| Demande, côté propriétaire | « Il manque : pièce d'identité » ou « 1 pièce à vérifier » au-dessus de « Accepter la demande », grisé tant que c'est le cas. |
| Demandes et visites, onglet « Visites » | Bouton « Régler les visites » vers la page du site (ou la liste des sites s'il y en a plusieurs). |

## Règles

- **Accepter une demande** exige toutes les pièces demandées « avant la décision » (la pièce d'identité toujours), reçues et validées. Une pièce attendue « avant l'entrée » ne bloque pas.
- **L'ordre des refus** : demande close ou expirée d'abord, puis pièce manquante, puis pièce à vérifier.
- **Désactiver les visites** garde les réglages ; la page publique n'affiche plus le bouton.
