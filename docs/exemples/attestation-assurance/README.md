# Attestation d'assurance déposée par le locataire (W17)

Le locataire dépose son attestation d'assurance depuis son espace, rubrique « Documents » (maquette « Navigation / 03 – Locataire · documents »). Le propriétaire la valide ou la refuse sur la fiche du box.

## Le parcours

1. **Le site la demande** : dans les réglages du site, « Documents demandés », l'attestation d'assurance est cochée. Sur la démo, c'est le cas des Box du Moulin.
2. **Bandeau chez le locataire** : « Attestation d'assurance à déposer », tant qu'il n'en a aucune en cours (à vérifier ou validée, et pas expirée).
3. **Dépôt** : « Déposer un document ». Il choisit le type (attestation d'assurance ou autre document), le box s'il en loue plusieurs, la date de fin de l'attestation, et le fichier (PDF ou photo, 10 Mo au plus). Une attestation déjà expirée est refusée tout de suite.
4. **Le propriétaire est prévenu** par email (`email-attestation-recue.eml`). Sur la fiche du box, le document est « À vérifier », avec « Valider » et « Refuser ».
5. **Refus** : avec un message facultatif, envoyé au locataire (`email-document-refuse.eml`, copie rangée dans « Documents et emails »). Chez le locataire, le document passe « Refusé, à renvoyer » et le bandeau revient.
6. **Validation** : le document passe « Validé, valable jusqu'au … ». Quand cette date passe, le bandeau revient pour l'attestation de l'année suivante.

| Règle | Pourquoi |
| --- | --- |
| Une nouvelle attestation remplace celle pas encore validée | Pas de doublon à vérifier pour le propriétaire |
| Celle validée reste jusqu'à la validation de la suivante | Le box n'est jamais sans attestation à cause d'un nouvel envoi |
| Un « autre document » s'ajoute sans rien remplacer | Il peut y en avoir plusieurs |
| « Refuser » ne vaut que pour l'espace locataire | Une pièce de demande de location se redemande, avec un motif et un délai (W9, W15) |

## Fichiers

| Fichier | Ce que c'est |
| --- | --- |
| [`appels.txt`](appels.txt) | Vrais appels de l'API sur la démo : bandeau, erreurs (sans date, expirée), dépôt, validation |
| [`attestation-exemple.pdf`](attestation-exemple.pdf) | Attestation fictive utilisée pour les appels |
| [`email-attestation-recue.eml`](email-attestation-recue.eml) | Email au propriétaire : « Attestation d'assurance de Sophie Bernard (box A07) » |
| [`email-document-refuse.eml`](email-document-refuse.eml) | Email au locataire : « Document à renvoyer – box A07 », avec le message du propriétaire |
| [Captures](../../rapport/W17) | Le parcours à l'écran, du bandeau au refus |
