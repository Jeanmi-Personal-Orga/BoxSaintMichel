# W5 — Suivi des paiements sur le site web

Branche `feat/w5-paiements`, partie de F1 (`feat/figma-shell`, PR #84).

## Ce qui a été fait

### Page « Suivi des paiements » (maquettes `Web / D / 02` à `07`)

| Élément | Comportement |
| --- | --- |
| Mois | Flèches mois précédent / suivant ; le mois est dans l'adresse (`/paiements?mois=2026-11`). Par défaut, le mois en cours à Paris. |
| Exporter | Télécharge le CSV comptable du mois affiché (`paiements-ABCSCI-2026-12.csv`). |
| Indicateurs | Reçus (montant encaissé, nombre de paiements confirmés), En attente (reste à recevoir hors retards), En retard (reste dû des retards, nombre de locataires). |
| Filtres | Tous, Payé, En attente (à recevoir ou payé en partie), En retard, avec leur nombre. |
| Tableau | Retards d'abord, puis ce qui reste à recevoir, puis les paiements reçus. Locataire, box et site, échéance, mode (reçu, ou mode annoncé par le locataire), montant, statut (« En retard · 6 j »), action. |
| Actions de ligne | Relancer (ou « Relancé aujourd'hui / hier » pendant 24 heures), Marquer comme reçu, Quittance (PDF). L'associé voit tout, sans action d'écriture. |
| Téléphone | Indicateurs compacts sur une ligne, une carte par échéance. |

### Panneau d'une échéance

- **En retard** : rappel de ce que reçoit le locataire, bouton « Relancer Thomas » (désactivé moins de 24 heures après une relance, avec l'explication), puis « Marquer comme reçu ».
- **À recevoir ou payée en partie** : « Comment avez-vous reçu ce paiement ? » (chèque, espèces, virement ; le mode annoncé par le locataire est présélectionné), montant reçu (le reste dû par défaut, un montant plus petit enregistre un paiement partiel), date de réception (au plus aujourd'hui). Le texte sous le formulaire dit ce qui part : quittance, reçu partiel ou reçu de dépôt.
- **Payée** : mode, date, « Confirmé par », numéro de quittance, téléchargement ; le propriétaire peut « Annuler la saisie » (fenêtre de confirmation qui dit ce qui est retiré).

### API

- `GET /companies/:id/payments/export` : export comptable CSV (filtres du suivi, format pour Excel en français). Détail du format : [`docs/exemples/paiements`](../exemples/paiements/README.md#export-comptable).
- Les lignes du suivi portent maintenant `lastReminderAt` (dernière relance) et, pour le locataire, `email`, `phone` et `paymentPreference`.

### Libellés

Les statuts d'échéance suivent les maquettes partout sur le site : « À recevoir » devient « En attente », « Impayé » devient « En retard ». L'export comptable garde « À recevoir » et « Impayé », termes de comptabilité.

Les panneaux latéraux (tous) sont blancs, comme dans les maquettes : depuis F1 ils prenaient le fond beige de la page.

## Captures

| Maquette | Site |
| --- | --- |
| ![maquette](W5/maquette-suivi.png) | ![suivi](W5/suivi.png) |
| ![maquette saisie](W5/maquette-saisie.png) | ![saisie](W5/saisie.png) |

Autres : [panneau d'un retard](W5/panneau-retard.png), [après la saisie](W5/apres-saisie.png), [téléphone](W5/telephone.png).

Écarts voulus avec la maquette : pas de colonne « Société » (le site affiche une société à la fois) ; colonne « Échéance » ajoutée (loyer ou dépôt, date due) ; relance par email seulement (pas de SMS en V1) ; le texte de la relance est résumé, l'email exact est celui des exemples P4.

## Documentation et exemples

- [`docs/exemples/paiements/export-2026-12.csv`](../exemples/paiements/export-2026-12.csv) et [`export-2026-12.txt`](../exemples/paiements/export-2026-12.txt) : export réel de la démonstration.
- [`docs/exemples/paiements/api/11-suivi-du-mois.json`](../exemples/paiements/api/11-suivi-du-mois.json) : la liste que lit la page.
- Script en lecture seule : `python3 apps/api/scripts/payment-export-example.py docs/exemples/paiements 2026-12`.
- Spécification de l'API : section « Export comptable ».

## Vérifications

- Tests d'intégration : 168 réussis (export : CSV du mois, tri, filtres, rôles, refus ; champs `lastReminderAt` et contact).
- Tests unitaires : API 73, web 24 (mois, jours de retard, relance de moins de 24 heures), shared 16.
- Mutations : tri de l'export inversé, filtres de l'export ignorés, numéro de quittance affiché sur un impayé, montant négatif neutralisé : chaque fois un test échoue.
- Parcours dans Chromium, 17 étapes sans erreur JavaScript : page et indicateurs, filtre En retard, panneau, relance (toast, ligne « Relancé aujourd'hui »), montant trop grand refusé, saisie (toast « Quittance envoyée »), ligne Payé, quittance PDF téléchargée, annulation par le propriétaire (retour en retard), export CSV, mois précédent, téléphone.
- Lint, typecheck, prettier : propres.

## Erreurs rencontrées et corrections

1. **Montant négatif transformé en texte dans le CSV.** La protection contre les formules (`=`, `+`, `-`, `@`) s'appliquait à toutes les cellules : « -0,50 » devenait « '-0,50 ». Elle ne s'applique plus qu'aux textes saisis (noms, références). Trouvé par le test unitaire.
2. **Numéro de quittance sur une échéance impayée.** Après une annulation de saisie, le numéro reste réservé à l'échéance (règle P3) ; le panneau et l'export l'affichaient sur une échéance redevenue en retard. Affiché seulement si l'échéance est payée.
3. **Caractère BOM invisible dans un test.** L'écriture du fichier a mis le vrai caractère au lieu de `﻿` ; le lint l'a refusé (`no-irregular-whitespace`). Remplacé par l'échappement.
4. **Push forcé refusé** après avoir rebasé l'ancienne branche W5 sur F1 : le travail est poussé sur une nouvelle branche, `feat/w5-paiements`. L'ancienne (`feat/w5-web-payments`, un commit de travail) peut être supprimée.
5. **Message d'erreur resté affiché** sous « Montant reçu » après correction : il s'efface maintenant dès que le champ change.
6. **« Relancé aujourd'hui » faux** pour une relance faite la veille au soir (moins de 24 heures) : « Relancé hier » selon la date de Paris.
7. **Libellé d'échéance sur deux lignes** (« Loyer de décembre 2026 ») : le mois est déjà en titre, la colonne affiche « Loyer » et la date due.
8. **Script de parcours** : un clic juste après la fermeture d'un panneau tombait sur son voile ; pause ajoutée. L'échéance de démonstration modifiée a été remise en retard par l'annulation depuis l'interface.

## État de la démonstration locale

Le parcours a envoyé une relance manuelle à Thomas Leroy (visible dans Mailpit) et consommé le numéro `ABCSCI-2026-0001`, réservé à l'échéance A03 de décembre. `npm run db:seed` remet tout à zéro.

## Points ouverts

- Vue « Toutes les sociétés » (colonne Société de la maquette) : le site travaille société par société.
- Prélèvements confirmés automatiquement : arrivent avec GoCardless (phase 3).
- Historique des paiements d'une échéance (plusieurs versements) : une échéance ne garde que la date et le mode du dernier.
