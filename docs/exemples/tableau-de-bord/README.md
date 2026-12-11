# Tableau de bord : exemples

Réponses réelles de `GET /companies/:companyId/dashboard` sur la démonstration (société ABCSCI, le 11 décembre 2026). Elles sont produites en lecture seule par :

```sh
python3 apps/api/scripts/dashboard-example.py docs/exemples/tableau-de-bord
```

| Fichier | Contenu |
| --- | --- |
| [`api/01-tableau-de-bord.json`](api/01-tableau-de-bord.json) | Le mois en cours : ce que lit la page à l'ouverture. |
| [`api/02-calendrier-mois-suivant.json`](api/02-calendrier-mois-suivant.json) | `?month=2027-01` : seul le calendrier change, les loyers restent ceux de décembre. |
| [`api/03-mois-invalide.json`](api/03-mois-invalide.json) | `?month=2026-13` : refus 400 avec le champ en cause. |

## Ce que contient la réponse

| Champ | Sens | Sur la page |
| --- | --- | --- |
| `today`, `rentMonth` | Jour et mois de Paris. | Phrase d'accueil (« Vendredi 11 décembre. … »), titres « Loyers de décembre ». |
| `units` | Box par statut, nombre de sites, box libres par site. | Indicateurs « Box occupés » (barre et taux) et « Box libres ». Lien vers Sites et box. |
| `rents` | Loyers du mois, dépôts exclus : `expectedCents` (attendu), `paidCents` (encaissé, paiements partiels compris) et quatre groupes `{ count, cents }`. | Indicateur « Loyers de décembre » et carte « Où en sont les loyers ». |
| `todo` | À traiter, du plus urgent au moins urgent. | Carte « À traiter », indicateur bleu, compteur du menu. |
| `next7Days` | Visites, échéances non soldées et fins de bail, d'aujourd'hui à J+7. | Carte « Les sept prochains jours ». |
| `calendar` | Jours du mois demandé marqués : `DUE` (échéance), `VISIT`, `REMINDER` (relance envoyée), `LEASE_END`. | Points sous les jours du calendrier, dans l'ordre de la légende. |

### Les quatre groupes de loyers

| Groupe | Échéances | Montant |
| --- | --- | --- |
| `paid` | payées | encaissé |
| `waiting` | à recevoir ou payées en partie, échéance passée ou du jour, pas encore en retard | reste dû |
| `late` | en retard | reste dû |
| `upcoming` | à recevoir ou payées en partie, échéance plus tard dans le mois | reste dû |

Exemple de calcul (test unitaire `apps/api/src/dashboard/build.test.ts`) : un loyer de 85 € payé 30 € le 10, alors qu'on est le 11, compte dans `waiting` pour 55 € ; les 30 € sont dans `paidCents`.

### « À traiter »

Trois sortes de lignes, dans cet ordre :

1. **`LATE_PAYMENT`** : une ligne par bail. Si un locataire a deux loyers en retard, ils sont additionnés (`payments: 2`, `remainingCents: 17000`) ; `id`, `dueDate` et `daysLate` sont ceux du plus ancien, `lastReminderAt` la relance la plus récente. Les retards les plus anciens passent devant.
2. **`VISIT`** : visites à confirmer qui n'ont pas encore eu lieu, la plus proche d'abord, même au-delà de sept jours.
3. **`APPLICATION`** : demandes en attente, la plus ancienne d'abord, avec le nombre de pièces à vérifier (`documentsToReview`).

Dans `01-tableau-de-bord.json`, Thomas Leroy a deux loyers en retard (novembre et décembre) : une seule ligne, 170 €, 36 jours depuis la plus ancienne échéance.

## Où mène chaque chiffre

| Élément | Adresse |
| --- | --- |
| À traiter (indicateur) | Carte « À traiter » de la même page (`#a-traiter`). |
| Box occupés, Box libres | `/gestion/:id/sites` |
| Loyers de décembre, « Voir le suivi des paiements » | `/gestion/:id/paiements?mois=2026-12` |
| Lignes Payé, En attente, En retard, À venir | `…/paiements?mois=2026-12&statut=paye`, `attente`, `retard`, `attente` |
| Retard d'un locataire | `…/paiements?mois=2026-11&paiement=<id>` : le panneau de l'échéance la plus ancienne s'ouvre. |
| Demande | `/gestion/:id/demandes?demande=<id>` |
| Échéances d'un jour | `…/paiements?mois=…&statut=attente` |
| Fin de bail | `/gestion/:id/locataires/<tenantId>` |

Les paramètres `statut` (`paye`, `attente`, `retard`) et `paiement` du suivi des paiements sont nouveaux (W6).
