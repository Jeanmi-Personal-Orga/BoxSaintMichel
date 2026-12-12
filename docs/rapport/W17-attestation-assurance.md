# W17 — Le locataire dépose son attestation d'assurance

Branche `feat/w17-attestation-assurance`. Ticket #104. Maquette « Mobile / Navigation / 03 – Locataire · documents » (bandeau « Attestation d'assurance à déposer », bouton « Déposer un document »). Ferme le point laissé ouvert par W11, le portail locataire.

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Le locataire dépose son attestation (ou un autre document) depuis « Documents » | « Déposer un document » : type, box, date de fin pour l'attestation, fichier. Bandeau quand le site la demande et qu'il n'en a pas en cours |
| Le propriétaire est prévenu et la valide ou la refuse | Email au propriétaire et au gestionnaire. Sur la fiche du box : « À vérifier », « Valider », « Refuser » avec un message facultatif, envoyé au locataire |
| Le locataire voit où en est son document | « Transmis, en attente de validation », « Validé, valable jusqu'au … », « Refusé, à renvoyer » |

### Détails

- **API** : `POST /tenant/documents` (le corps est le fichier, comme pour les pièces des candidats) et `POST /companies/:companyId/documents/:documentId/reject`. La validation existante sert aussi ici. Le format est vérifié sur le contenu du fichier, pas sur son nom.
- **Bandeau** : `TenantLease.insuranceNeeded`, calculé par l'API. Le site demande l'attestation (réglage des pièces demandées, W9), et le locataire n'en a aucune à vérifier ou validée, encore valable. Une attestation expirée fait revenir le bandeau.
- **Remplacement** : une nouvelle attestation remplace celle pas encore validée ou refusée. Celle validée reste jusqu'à la validation de la suivante. Les « autres documents » s'ajoutent.
- **Refus** : réservé aux documents de l'espace locataire. Une pièce de demande de location se redemande, avec un motif et un délai (W9, W15). L'email de refus est rangé sur le locataire, dans « Documents et emails ».
- **Démo** : Les Box du Moulin demandent maintenant l'attestation. Sophie Bernard (A07) voit le bandeau.
- **En route** : le dépôt d'une pièce par un candidat regardait encore les 7 jours depuis la demande, et non la date d'expiration enregistrée depuis W15. Une demande prolongée par une pièce redemandée refusait donc le dépôt. C'est corrigé.

## Captures

| | |
| --- | --- |
| ![Bandeau](W17/1-bandeau-documents.png) | ![Déposer](W17/2-deposer-attestation.png) |
| « Documents » : le bandeau, comme la maquette | « Déposer un document » |
| ![Transmise](W17/3-attestation-transmise.png) | ![Fiche du box](W17/4-fiche-box-a-verifier.png) |
| Transmise, le bandeau disparaît | Fiche du box : « À vérifier », « Valider », « Refuser » |
| ![Refuser](W17/5-refuser.png) | ![À renvoyer](W17/6-refuse-a-renvoyer.png) |
| Refus avec un message | Chez le locataire : « Refusé, à renvoyer », le bandeau revient |

## Vérifications

- **Tests en base** : 240, dont 6 nouveaux (`tenant-documents.db.test.ts`) :
  - erreurs : sans date, attestation expirée, mauvais format, bail d'un autre (404), rien n'est écrit sur le disque ;
  - dépôt : le propriétaire est prévenu et le bandeau disparaît ;
  - remplacement de l'attestation non validée ;
  - refus avec message : l'associé n'y a pas droit (403), l'email part et le bandeau revient ;
  - validation, puis expiration ;
  - refus impossible sur une pièce de demande de location.
- **Parcours de bout en bout** : 5 sur 5. Le parcours du locataire dépose son attestation, puis le propriétaire la valide sur la fiche du box.
- **Sur la démo** : avec Sophie Bernard et le propriétaire d'ABCSCI. Bandeau, dépôt, email reçu dans Mailpit, refus avec message, email au locataire, nouveau dépôt, validation (`docs/exemples/attestation-assurance/appels.txt`).
- **Autres tests, lint, types, Prettier** : propres.

## Points ouverts

- **Rappel avant expiration** : rien n'est envoyé quand l'attestation approche de sa fin. Le bandeau revient le lendemain. Un rappel par email irait avec les relances (tâche planifiée).
- **Exigée avant l'entrée** : la case « exigée » du réglage des pièces vaut pour les candidats. L'attestation d'un locataire n'empêche pas d'activer le bail.

## Exemples

`docs/exemples/attestation-assurance` : le parcours, les vrais appels de l'API, les deux emails et l'attestation fictive utilisée.
