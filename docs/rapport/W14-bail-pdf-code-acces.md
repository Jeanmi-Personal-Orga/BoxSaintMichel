# W14 — Bail en PDF et email du code d'accès

Branche `feat/w14-bail-pdf-code-acces`. Ticket #101. Ferme le point resté ouvert depuis W9, repris par W10 et W11 : « pas encore d'email avec le code d'accès, ni de bail en PDF ».

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Le bail se télécharge en PDF depuis la fiche du box et l'espace locataire | Lien « Télécharger le bail en PDF » sur la fiche du box (propriétaire), sur « Votre bail » (candidat, maquette « Web / E / 09 »), et ligne « Bail de location » en tête de « Bail et documents » (locataire) |
| Au premier paiement reçu, le locataire reçoit son code d'accès par email | Email « Votre code d'accès – box … » quand le code devient visible dans son espace, puis « Nouveau code d'accès » si le propriétaire le change |

### Bail en PDF

- **Produit à la demande** : le PDF est fait à chaque téléchargement, d'après le bail enregistré (`leases/document.ts`). Il suit donc les modifications d'un brouillon, et son en-tête dit où en est le bail : « À signer », « Signé », « En cours » ou « Terminé ».
- **Même texte que la page** : les lignes (box, durée, entrée, loyer, dépôt, préavis, paiement, référence) et les deux paragraphes de conditions viennent maintenant de `@loumybox/shared` (`LEASE_CLAUSES`, `LEASE_NOTICE`, `LEASE_OPEN_DURATION`). La page « Votre bail » et le PDF ne peuvent plus se contredire.
- **Signature** : le PDF dit comment le bail a été signé. Une signature simulée pendant la bêta est présentée comme telle, sans valeur de signature électronique certifiée.
- **Mise en page commune** : polices, couleurs, tableau et pied de page des documents PDF sont rangés dans `files/pdf.ts`. Les quittances l'utilisent aussi, sans changement visible.

### Email du code d'accès

- **Quand** : au paiement confirmé, ou à la saisie du code si un paiement est déjà reçu. Même règle que le portail : bail actif, premier paiement reçu, code renseigné.
- **Une seule fois** : nouvelle colonne `Lease.accessCodeSentAt` (migration `20261212140000_lease_access_code_sent`). Elle est posée par une mise à jour conditionnelle, avant l'envoi : deux paiements confirmés en même temps n'envoient qu'un email.
- **Code changé** : le locataire qui avait reçu l'ancien code reçoit « Nouveau code d'accès ». Enregistrer le même code ou retirer le code n'envoie rien.
- **Échec d'envoi** : le paiement et le code restent enregistrés. L'erreur est inscrite au journal, la date d'envoi est effacée, et le prochain paiement ou changement de code réessaie.
- **Copie rangée sans le code** : l'email est rangé dans « Documents et emails », comme les quittances, avec `••••` à la place du code. Le code reste chiffré en base et n'est écrit en clair nulle part.

### Textes

- La carte « Code d'accès » du locataire et l'écran « Bail signé » disent maintenant que le code est envoyé par email.
- Le champ « Code d'accès » de la fiche du box indique qu'il est envoyé au locataire.

## Captures

| | |
| --- | --- |
| ![Fiche du box](W14/1-fiche-box-bail-pdf.png) | ![Espace locataire](W14/2-espace-locataire-bail.png) |
| Fiche du box B19 : lien sous le bail, emails du code rangés | « Mon box » de Sophie Bernard : le bail en tête de « Bail et documents » |
| ![Bail en PDF](W14/3-bail-pdf.png) | |
| Le bail de B19 en PDF, une fois activé | |

## Vérifications

- **Tests en base** : 233, dont 7 nouveaux (`lease-documents.db.test.ts`). Ils couvrent : les droits sur le PDF, le bail brouillon du candidat, l'envoi unique, la copie masquée, l'absence d'email sans code ou pour un brouillon, le code saisi puis changé, la reprise après un échec et les envois simultanés, et le paiement enregistré même quand l'email échoue.
- **Autres tests** : 94 unitaires de l'API, 63 du web, 16 du paquet partagé, 13 du mobile.
- **Parcours de bout en bout** : 5 sur 5. Le parcours locataire vérifie l'email du code (4719) et télécharge le bail. Le parcours candidat télécharge le bail avant de signer.
- **Scénario réel sur la démo** : bail de B19 activé, code saisi, dépôt puis loyer confirmés, code changé. Les emails sont arrivés dans Mailpit dans l'ordre attendu (voir `appels.txt`).
- **Qualité** : lint, types et Prettier sont propres.

## Erreurs rencontrées et corrections

1. **Code masqué par recherche de texte** : la première version remplaçait le code partout dans la copie rangée. Un code court comme « 12 » aurait aussi masqué des dates ou des montants. La copie est maintenant écrite avec `••••` à la place du code, et rien d'autre ne change.
2. **Code saisi après le paiement** : avec la règle « une seule fois », un code saisi après le premier paiement serait parti comme « Nouveau code ». Ce cas envoie maintenant le premier email.
3. **Parcours de bout en bout au premier lancement** : 4 parcours sur 5 ont échoué la première fois, pendant que Next compilait les pages. Relancés, ils passent tous.

## Points ouverts

- **Bail déposé** : le PDF produit est celui des conditions enregistrées. Un bail signé sur papier se dépose toujours comme document du box, et apparaît alors à côté.
- **Préavis** : « Un mois », comme sur la maquette, en attendant la validation des règles (#7).

## Exemples

`docs/exemples/bail-code-acces` : les trois PDF, les deux emails (`.eml` et `.html`) tels que reçus dans Mailpit, et `appels.txt`, le scénario complet avec les réponses réelles de l'API.
