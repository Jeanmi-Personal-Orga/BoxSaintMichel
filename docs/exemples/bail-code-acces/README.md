# Bail en PDF et email du code d'accès (W14)

## Bail en PDF

Le bail se télécharge en PDF depuis trois endroits :

- la fiche du box, côté propriétaire (« Télécharger le bail en PDF », sous le bail) ;
- la page « Votre bail » du candidat, avant de signer (maquette « Web / E / 09 ») ;
- « Mon box » du locataire, en tête de « Bail et documents ».

Le PDF est produit à chaque téléchargement, d'après le bail enregistré. Il dit donc toujours où en est le bail : « À signer », « Signé », « En cours » ou « Terminé ». Il reprend les lignes et les conditions de la page « Votre bail ». Le texte est rangé une seule fois, dans `@loumybox/shared` (`LEASE_CLAUSES`).

| Fichier | Ce que c'est |
| --- | --- |
| [`bail-B19-a-signer.pdf`](bail-B19-a-signer.pdf) | Bail de Yanis Benali, brouillon, avant signature |
| [`bail-B19-en-cours.pdf`](bail-B19-en-cours.pdf) | Le même, une fois activé par le propriétaire |
| [`bail-A07-locataire.pdf`](bail-A07-locataire.pdf) | Bail de Sophie Bernard, téléchargé depuis son espace (`/tenant/leases/:id/pdf`) |

| Route | Droits |
| --- | --- |
| `GET /companies/:companyId/leases/:leaseId/pdf` | Propriétaire, gestionnaire, associé |
| `GET /tenant/leases/:leaseId/pdf` | Le locataire du bail (le candidat aussi, pour son bail à signer) |

## Email du code d'accès

Le document Paiements le prévoit : le code est envoyé quand le propriétaire confirme le premier paiement. L'email part au moment où le code devient visible dans l'espace du locataire, avec la même règle que le portail : bail actif, premier paiement reçu, code renseigné.

| Situation | Email |
| --- | --- |
| Premier paiement confirmé, code déjà saisi | « Votre code d'accès – box … » |
| Code saisi après le premier paiement | « Votre code d'accès – box … » |
| Paiements suivants | Aucun |
| Code changé, alors que le locataire avait reçu l'ancien | « Nouveau code d'accès – box … » |
| Même code enregistré de nouveau, code retiré, pas de paiement, bail brouillon | Aucun |

- **Un seul envoi** : la date d'envoi est gardée sur le bail (`accessCodeSentAt`). Deux paiements confirmés en même temps n'envoient qu'un email.
- **Si l'envoi échoue** : le paiement et le code restent enregistrés, et l'erreur est inscrite au journal de l'API. La date d'envoi est effacée, et le prochain paiement ou changement de code réessaie.
- **Copie rangée** : l'email est rangé dans « Documents et emails » (box et locataire), comme les quittances. Le code y est remplacé par `••••` : il n'est gardé en clair nulle part.

| Fichier | Ce que c'est |
| --- | --- |
| [`email-code-acces.eml`](email-code-acces.eml), [`.html`](email-code-acces.html) | Email reçu par Yanis Benali au premier paiement (Mailpit) |
| [`email-nouveau-code.eml`](email-nouveau-code.eml), [`.html`](email-nouveau-code.html) | Email reçu après le changement de code |
| [`appels.txt`](appels.txt) | Le scénario complet, avec les réponses réelles de l'API et ce qui arrive dans Mailpit |

Les deux emails sont aussi dans l'aperçu : `docker compose exec api npm run emails:apercu`.
