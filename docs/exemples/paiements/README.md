# Exemples : paiements, quittances et reçus

Fichiers produits par le code réel de Loumybox, pour voir sans lancer l'application ce que font les tâches P2 (#21, saisie des paiements et retards), P3 (#22, quittances et reçus) et P4 (#23, relances).

## Documents PDF

| Fichier | Quand il est émis | Ce qu'il montre |
| --- | --- | --- |
| [`quittance-loyer.pdf`](quittance-loyer.pdf) | Loyer entièrement payé | Quittance numérotée `ABCSCI-2027-0001`, mention « pour acquit » |
| [`recu-paiement-partiel.pdf`](recu-paiement-partiel.pdf) | Loyer payé en partie | Reçu non numéroté, avec le reste dû. Jamais intitulé « quittance » |
| [`recu-depot-garantie.pdf`](recu-depot-garantie.pdf) | Dépôt de garantie payé | Reçu de dépôt, avec le rappel des conditions de restitution |
| [`quittance-demo.pdf`](quittance-demo.pdf) | Saisie réelle sur la démonstration (box A03) | La quittance telle que l'API l'émet. Sans SIRET ni adresse, car les sociétés de démonstration n'en ont pas |

**Données des trois premiers** : elles sont fictives, SIRET compris.

**Mise en page** : elle suit la charte graphique.

- **Polices** : Cormorant Garamond pour les titres, Inter pour le texte. Elles sont intégrées au PDF, donc tout nom s'affiche, y compris « Łódź » ou « Nguyễn ».
- **Couleurs** : bleu nuit, gris ardoise et bleu pétrole.

**Régénérer les PDF** après un changement de mise en page : `node apps/api/scripts/receipt-examples.ts`.

## Échanges avec l'API

Le dossier [`api/`](api/) contient une suite réelle de requêtes sur les données de démonstration, avec la réponse reçue pour chacune. Les identifiants de société et d'échéance sont remplacés par `:companyId` et `:paymentId` dans les routes. Les montants sont en centimes.

| Fichier | Étape |
| --- | --- |
| `01-liste-retards.json` | Échéances en retard, avec les totaux |
| `02-detail-echeance.json` | Détail d'une échéance du box A03 (relances, auteur de la saisie) |
| `03-saisie-trop-grande.json` | Montant au-delà du reste dû : refusé (`PAYMENT_TOO_LARGE`) |
| `04-saisie-partielle.json` | 30 € en espèces : l'échéance dépassée reste en retard, et un reçu est émis |
| `05-saisie-solde.json` | Le solde par virement : payée, quittance `ABCSCI-2026-0001` |
| `06-annulation.json` | Annulation par le propriétaire : tout est retiré, quittance comprise |
| `07-annulation-sans-saisie.json` | Seconde annulation : refusée (`PAYMENT_NOT_CONFIRMED`) |
| `08-liste-decembre.json` | Échéances de décembre 2026 avec leurs totaux |
| `09-relance-manuelle.json` | Relance manuelle d'un loyer en retard depuis 35 jours (texte du niveau 3), enregistrée au niveau 0 |
| `10-relance-trop-tot.json` | Seconde relance dans les 24 heures : refusée (`REMINDER_TOO_SOON`) |
| `11-suivi-du-mois.json` | La liste que lit la page « Suivi des paiements » (W5) : chaque ligne porte `lastReminderAt` et le contact du locataire (`email`, `phone`, `paymentPreference`) |

Les fichiers 01 à 10 datent de P2 à P4, avant l'ajout de ces champs : `11-suivi-du-mois.json`
montre la forme actuelle d'une ligne.

**Régénérer ces échanges** : l'API et Mailpit doivent tourner (`docker compose up`). Lancez ensuite `python3 apps/api/scripts/payment-api-examples.py docs/exemples/paiements`, puis `npm run db:seed` pour remettre la démonstration en état.

## Export comptable

| Fichier | Contenu |
| --- | --- |
| [`export-2026-12.csv`](export-2026-12.csv) | Export de décembre 2026 sur la démonstration, tel que l'API le renvoie (`GET …/payments/export?month=2026-12`) |
| [`export-2026-12.txt`](export-2026-12.txt) | La requête et les en-têtes de la réponse (type, nom du fichier) |

Format pour Excel en français : UTF-8 avec BOM, séparateur `;`, virgule décimale sans symbole
(`85,00`), dates `JJ/MM/AAAA`, fins de ligne CRLF. Une ligne par échéance, triée par date
d'échéance puis par box. Les filtres sont ceux du suivi (`month`, `status`, `siteId`,
`tenantId`, `leaseId`) ; sans `month`, tout l'historique (`paiements-ABCSCI.csv`).

Les textes saisis (noms, références) qui commencent par `=`, `+`, `-` ou `@` sont précédés d'une
apostrophe, pour que le tableur ne les exécute pas comme des formules. Les montants et les dates
ne le sont jamais.

Régénérer : `python3 apps/api/scripts/payment-export-example.py docs/exemples/paiements 2026-12`
(lecture seule, aucune donnée modifiée).

## Page web « Suivi des paiements »

`/gestion/<société>/paiements?mois=2026-12` : le mois est dans l'adresse, le mois en cours par
défaut. Captures et parcours vérifié : [rapport W5](../../rapport/W5-suivi-paiements.md).

| Action | Requête |
| --- | --- |
| Afficher le mois | `GET …/payments?month=2026-12&limit=200` (pages suivantes avec `cursor`) |
| Ouvrir une échéance | `GET …/payments/:paymentId` |
| Relancer | `POST …/payments/:paymentId/remind` |
| Marquer comme reçu | `POST …/payments/:paymentId/confirm` `{ "amountCents": 8500, "paidAt": "2026-12-11", "method": "TRANSFER" }` |
| Quittance | `GET …/payments/:paymentId/receipt` |
| Annuler la saisie | `POST …/payments/:paymentId/cancel-confirmation` (propriétaire) |
| Exporter | `GET …/payments/export?month=2026-12` |

## Emails

Le dossier [`emails/`](emails/) contient les emails reçus par Mailpit pendant ces échanges, au format `.eml`. Ils s'ouvrent dans un logiciel de messagerie.

| Fichier | Objet |
| --- | --- |
| `email-recu-partiel.eml` | Reçu de paiement – loyer de novembre 2026 – box A03 |
| `email-quittance.eml` | Quittance de loyer – novembre 2026 – box A03 |
| `email-relance-manuelle.eml` | Loyer de novembre 2026 : merci de régulariser (relance manuelle) |
| `relance-niveau-1.eml` | Loyer de janvier 2027 : paiement en attente (5 jours de retard) |
| `relance-niveau-2.eml` | Loyer de janvier 2027 toujours en attente (15 jours) |
| `relance-niveau-3.eml` | Loyer de janvier 2027 : merci de régulariser (30 jours) |

**Expéditeur** : « ABCSCI via Loumybox », comme le veut la charte éditoriale.

**Pièce jointe** : le PDF.

**Réponses** : elles vont à la société, grâce à l'en-tête `Reply-To`, et pas à l'adresse d'envoi de Loumybox.

**Origine des fichiers** :

- **Relances de niveau 1 à 3** : textes de la charte éditoriale, générés avec des données fictives par `node apps/api/scripts/reminder-examples.ts`. Leur date est celle où elles partiraient, d'après l'exemple du document Paiements (échéance le 5 janvier, relances les 10 et 20 janvier, puis le 4 février).
- **Autres emails** : reçus pour de vrai pendant les échanges avec l'API.
