# E2 et E3 — Réception des emails et consultation des emails rangés

Branche `feat/e2-e3-emails-fiches`. Tickets #25 (E2) et #26 (E3).

L'essentiel de ces deux tickets a été fait avec W12 (#75, rapport `W12-emails-ranges.md`). Ce rapport vérifie chaque critère, et ajoute ce qui manquait au premier : l'email visible sur la fiche du box.

## Critères

| Ticket | Critère | Fait |
| --- | --- | --- |
| E2 | Un email d'un locataire connu apparaît sur la fiche de son box | `POST /webhooks/inbound-email` range l'email chez le locataire, et dans son box s'il n'en loue qu'un (W12). **Nouveau** : la fiche du box a une section « Emails » avec ses trois derniers emails, reçus et envoyés. Chacun s'ouvre dans « Documents et emails ». La fiche du locataire a la même section. |
| E3 | Le propriétaire retrouve les emails par société, site, box ou locataire | `GET /companies/:id/emails` avec les filtres `siteId`, `unitId`, `tenantId` (sans filtre : toute la société), `direction`, `unfiled` et `q`. Sur la page « Documents et emails », le coffre-fort filtre par société, site ou box, et une liste filtre par locataire (W12). |

## Ce qui change

- **Section « Emails »** (`components/emails/recent-emails.tsx`) :
  - sur la fiche du box et sur celle du locataire, pour le propriétaire et le gestionnaire (l'associé ne voit pas les emails) ;
  - les trois derniers emails, avec correspondant, date et objet ;
  - « Voir tous les emails » ouvre « Documents et emails » déjà filtré.
- **Accessibilité** : les sections des fiches portent leur titre comme nom (`aria-label`). Un lecteur d'écran annonce « Emails », « Bail », « Documents ».
- **Parcours de bout en bout** `e2e/tests/emails.spec.ts` : un email d'une locataire arrive par la réception, apparaît sur la fiche de son box, puis s'ouvre dans « Documents et emails ». Il tourne en CI avec les autres.
- **Parcours propriétaire** : 60 secondes pour la première page après l'inscription, lente quand les parcours tournent ensemble.

## Vérifications

- **Tests** : 63 tests web et les 4 parcours de bout en bout passent. Lint, types et Prettier sont propres.
- **Données de démo** : la fiche du box A03 montre « Retard de paiement de décembre » de Thomas Leroy, et sa fiche locataire aussi.

## Captures

| | |
| --- | --- |
| ![Box A03](E2-E3/1-fiche-box-a03.png) | ![Thomas Leroy](E2-E3/2-fiche-locataire.png) |
| Fiche du box A03 : section « Emails » | Fiche de Thomas Leroy |

## Points ouverts

- **Production** : brancher le relais du service d'emails choisi (#5) sur la réception. Le MX et les variables sont décrits dans `docs/exemples/envoi-emails/README.md`.
- **Pièces jointes** : elles ne sont pas encore conservées (relevé dans W12).
