# W21 — Plusieurs sociétés : page Sociétés, vue « Toutes les sociétés », favicon

Branche `feat/w21-toutes-les-societes`. Ticket #108. Points ouverts de W5 (colonne Société du suivi), W6 (onglets de la carte des loyers) et W7 (une seule société par la prise en main). Maquettes « Web / Navigation / 03 – Sociétés », « Web / D / 01 » et « Web / D / 02 ».

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Un bouton de la page Sociétés mène à la prise en main d'une nouvelle société | Nouvelle rubrique « Administration › Sociétés ». « Ajouter une société » ouvre la prise en main (`?nouvelle=1`), avec « Revenir à mes sociétés » |
| Le tableau de bord et les paiements proposent la vue « Toutes les sociétés » des maquettes | « Toutes les sociétés » dans le sélecteur de l'en-tête. Le tableau de bord additionne les sociétés, et la carte des loyers a un onglet par société. Le suivi des paiements montre la colonne « Société » |
| Le site a un favicon | `app/icon.svg` (« L » sur fond bleu pétrole, couleur de la charte) et `app/apple-icon.png` (180 px, écran d'accueil iPhone) |

### Détails

- **API** : trois routes pour l'utilisateur connecté, sur toutes ses sociétés :
  - `GET /me/dashboard`. Le calcul du tableau de bord prend maintenant une liste de sociétés ; une seule pour `/companies/:id/dashboard`, sans changement de résultat ;
  - `GET /me/payments`. Même filtre et mêmes totaux que le suivi d'une société, avec la société de chaque échéance ;
  - `GET /me/companies`, pour la page Sociétés.
  - Chaque chose à traiter et chaque évènement du tableau de bord porte maintenant son `companyId`, pour y mener depuis la vue de toutes les sociétés.
- **Web** :
  - `?societes=toutes` sur le tableau de bord et le suivi. Le menu garde la vue pour ces rubriques ; les autres restent par société ;
  - une échéance d'une autre société s'ouvre dans le suivi de celle-ci, avec les droits qu'on y a. L'export reste par société ;
  - la page Sociétés a une carte par société : adresse email dédiée, siège, sites, box loués, membres (« Lecture seule » pour les associés), invitations en attente, « Inviter un associé » pour le propriétaire.
- **Écart avec la maquette** : la ligne « Compte bancaire » n'est pas affichée. Il n'y a aucune donnée bancaire pendant la bêta.

## Captures

| | |
| --- | --- |
| ![Sociétés](W21/1-societes.png) | ![Inviter](W21/2-inviter.png) |
| Page Sociétés de Claire Martin : propriétaire d'ABCSCI, associée de CFVSCI | « Inviter un associé » depuis la carte |
| ![Sélecteur](W21/3-selecteur.png) | ![Tableau de bord](W21/4-tableau-de-bord-toutes.png) |
| Le sélecteur de l'en-tête | Tableau de bord de toutes les sociétés : 29 box loués sur 37, comme la maquette |
| ![Loyers CFVSCI](W21/5-loyers-cfvsci.png) | ![Paiements](W21/6-paiements-toutes.png) |
| Onglet CFVSCI de la carte des loyers | Suivi des paiements de toutes les sociétés, colonne « Société » ; CFVSCI en lecture seule (« Voir ») |
| ![Nouvelle société](W21/7-nouvelle-societe.png) | |
| « Ajouter une société » : la prise en main, avec « Revenir à mes sociétés » | |

## Vérifications

- **Tests en base** : 256, dont 3 nouveaux dans `all-companies.db.test.ts` :
  - le tableau de bord additionne les sociétés de l'utilisateur, et seulement elles. Les loyers de chacune sont donnés à part, et chaque retard porte sa société. Celui d'une société reste inchangé ;
  - le suivi réunit les échéances, chacune avec sa société ; le filtre par statut fonctionne ; sans session : 401 ;
  - la page Sociétés : sites, box, membres ; les invitations seulement pour le propriétaire.
- **Tests existants** : tableau de bord, paiements et sociétés inchangés. Les fixtures du tableau de bord portent maintenant `companyId`.
- **Parcours de bout en bout** : un nouveau parcours, `societes.spec.ts` : page Sociétés, invitation, « Toutes les sociétés » sur le tableau de bord puis le suivi, nouvelle société par la prise en main. 8 sur 8 (avec 3 parcours en parallèle : à 8 en même temps, le serveur de développement de Next, qui compile chaque page à la demande, sature la machine).
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Rubriques par société** : sites, demandes, locataires et documents n'ont pas de vue « Toutes les sociétés ». Les maquettes n'en montrent pas.
- **Export** : il reste par société. Un export de toutes les sociétés mélangerait deux comptabilités.
- **Compte bancaire** de la page Sociétés : à afficher (masqué, « FR76 •••• 4410 ») quand les données bancaires arriveront.

## Exemples

`docs/exemples/toutes-les-societes` : les règles et les vrais appels de l'API sur la démo.
