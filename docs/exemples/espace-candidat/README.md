# Espace candidat : suivi de la demande et signature du bail

Réponses réelles de l'API locale et emails capturés dans Mailpit, le 11 décembre 2026, sur le site de démonstration « Box Saint-Michel » (CFVSCI). Le candidat Lucas Moreau demande le box B13 ; le propriétaire accepte, Lucas signe, le propriétaire active le bail et enregistre le chèque. Les identifiants changent d'un essai à l'autre.

## Fichiers

| Fichier | Contenu |
| --- | --- |
| [`api/1-suivi-en-attente.json`](api/1-suivi-en-attente.json) | `GET /me/applications` : demande en attente, avec son expiration, le box, la société et son contact. |
| [`api/2-suivi-acceptee.json`](api/2-suivi-acceptee.json) | La même, acceptée : le bail en préparation commence à la date d'entrée souhaitée. |
| [`api/3-signature.json`](api/3-signature.json) | `POST /me/applications/:id/sign` : signature simulée. |
| [`api/3b-signature-mauvais-nom.json`](api/3b-signature-mauvais-nom.json) | Un autre nom que celui de la fiche : 400 sous le champ. |
| [`api/3c-signature-sans-case.json`](api/3c-signature-sans-case.json) | Case « J'ai lu le bail » non cochée : 400. |
| [`api/3d-signature-deja-faite.json`](api/3d-signature-deja-faite.json) | Seconde signature : 409 `LEASE_NOT_DRAFT`. |
| [`api/4-suivi-code-acces.json`](api/4-suivi-code-acces.json) | Bail actif et chèque reçu : `firstPaymentReceived` et le code d'accès. |
| [`api/5-annulation.json`](api/5-annulation.json) | `POST /me/applications/:id/cancel` sur une seconde demande, en attente. |
| [`api/5b-annulation-bail-signe.json`](api/5b-annulation-bail-signe.json) | Annulation refusée une fois le bail signé : 409 `APPLICATION_NOT_PENDING`. |
| [`emails/demande-acceptee-candidat.eml`](emails/demande-acceptee-candidat.eml) | « Votre demande pour le box B13 est acceptée », avec le lien « Lire et signer le bail ». |
| [`emails/bail-signe-proprietaire.eml`](emails/bail-signe-proprietaire.eml) | « Bail signé pour le box B13 », au propriétaire et au gestionnaire, avec le lien vers la fiche du locataire. |

## Les pages

| Adresse | Rôle |
| --- | --- |
| `/espace` | « Mon box » : la demande en cours (ou la dernière), ses étapes jusqu'au code d'accès, « Annuler ma demande » et « Lire et signer le bail » quand c'est possible. À côté : le propriétaire (« Écrire au propriétaire ») et les autres demandes. |
| `/espace/bail/<id>` | « Votre bail » : conditions du bail, nom et prénom, case à cocher, « Signer le bail ». Puis « Bail signé » : ce qu'il reste à régler et à qui (chèque à l'ordre de…, IBAN et libellé pour un virement, espèces). |

Un compte locataire sans société arrive sur `/espace` à la connexion. Un propriétaire qui est aussi locataire y va par son menu (« Mon espace locataire »). Après l'envoi d'une demande, « Suivre ma demande » y mène.

## Étapes du suivi

| Statut | Étapes |
| --- | --- |
| En attente | Demande envoyée ✓ · Réponse du propriétaire (avant le …) · Signature du bail · Paiement et code d'accès |
| Acceptée | Demande envoyée ✓ · Demande acceptée ✓ · Signature du bail (à faire maintenant) · Paiement et code d'accès |
| Bail signé | … · Signature du bail ✓ (signé le …) · Paiement et code d'accès (en cours) |
| Premier paiement reçu | Toutes les étapes faites ; le code d'accès s'affiche en tête. |
| Refusée, annulée, expirée | Demande envoyée ✓ · Demande refusée / annulée / expirée |

## Règles

- **Annulation** : possible en attente, ou acceptée tant que le bail n'est ni signé ni payé ; le box redevient libre et le bail préparé est supprimé.
- **Signature** : seulement une demande acceptée, avec le nom de la fiche (casse, accents et espaces ignorés), une seule fois. La date et le mode `SIMULATED` sont gardés avec le bail ; le journal note `LEASE_SIGNED`. Le propriétaire active ensuite le bail.
- **Date de début du bail** : l'entrée souhaitée si elle est encore à venir à l'acceptation, sinon le jour de l'acceptation.
- **Code d'accès** : donné seulement quand le bail est actif et qu'un premier paiement est reçu.
- **IBAN** : donné seulement pour un virement, une fois le bail créé.
