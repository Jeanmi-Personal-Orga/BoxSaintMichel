# W9 (1/3) — Espace candidat : suivi de la demande et signature du bail

Branche `feat/w9-espace-candidat`, partie de `main` après la fusion de W8 (#88). Ticket #72, premier critère : « Suivi et annulation de la demande ; signature simulée ». Les pièces (2/3) et les visites (3/3) suivent dans d'autres demandes de fusion.

## Ce qui a été fait

### Site web

| Page | Comportement |
| --- | --- |
| `/espace` | Maquettes « Web / E / 07 et 08 ». « Bonjour Lucas », la demande en cours : box, surface, loyer, entrée souhaitée, paiement choisi, et ses quatre étapes jusqu'au code d'accès. « Annuler ma demande » (avec confirmation) et « Lire et signer le bail » quand c'est possible. À côté : « Votre propriétaire » avec « Écrire au propriétaire », et les autres demandes. |
| `/espace/bail/<id>` | Maquettes « E / 09 et 10 ». Conditions du bail, nom et prénom, « J'ai lu le bail et j'en accepte les conditions », « Signer le bail ». Puis « Bail signé » : chèque à l'ordre de la société, virement avec IBAN et libellé, ou espèces, avec le total à l'entrée. |
| Connexion | Un compte locataire sans société arrive sur `/espace`. Un propriétaire aussi locataire y va par « Mon espace locataire » dans son menu. |
| Demande envoyée (W8) | Nouveau bouton « Suivre ma demande ». |

### API

- **`GET /me/applications`** : tout ce qu'il faut au suivi.
  - Le box, le site, la société et le contact du propriétaire.
  - Le paiement choisi et l'expiration de la demande.
  - Le bail une fois la demande acceptée.
  - L'IBAN pour un virement, et le code d'accès une fois le bail actif et un premier paiement reçu.
- **`POST /me/applications/:id/sign`** : signature simulée.
  - Exige le nom de la fiche et la case cochée ; une seule fois.
  - Garde la date et le mode `SIMULATED`, et note `LEASE_SIGNED` au journal.
  - Prévient le propriétaire et le gestionnaire par email.
- **Acceptation** : le bail commence à l'entrée souhaitée si elle est encore à venir, et non plus le jour de l'acceptation.
- **Email d'acceptation** : il mène au bail à signer.

## Captures

| Maquette | Site |
| --- | --- |
| ![maquette](W9/maquette-acceptee.png) | ![acceptée](W9/2-acceptee.png) |
| ![maquette bail](W9/maquette-bail.png) | ![bail](W9/3-bail.png) |
| ![maquette bail signé](W9/maquette-bail-signe.png) | ![bail signé](W9/4-bail-signe.png) |

Autres : [en attente](W9/1-en-attente.png), [code d'accès](W9/5-code.png), [demande annulée](W9/6-annulee.png), [téléphone](W9/telephone.png).

Écarts voulus avec la maquette :

- **Pas de code SMS ni de « Renvoyer le code »** : la signature est simulée pendant la bêta, sans envoi de SMS. L'encadré le dit.
- **Pas de « Télécharger le bail en PDF »** : le PDF du bail n'existe pas encore. Les conditions principales sont affichées sur la page.
- **Menu réduit à « Mon box »** : « Paiements », « Documents » et « Compte » arrivent avec la suite de l'espace locataire.
- **« Pièces transmises » absent** : avec les pièces (W9, 2/3).
- **Code d'accès dans l'espace seulement**, pas par email : aucun email ne porte le code aujourd'hui. La page le dit.
- **« Réponse sous 7 jours »** et la date d'expiration réelle, au lieu de « 48 h ».

## Documentation et exemples

- [`docs/exemples/espace-candidat/README.md`](../exemples/espace-candidat/README.md) : pages, étapes du suivi, règles.
- **Exemples** : 9 réponses JSON réelles (suivi à chaque étape, signature et ses refus, annulations) et 2 emails (`.eml`) : demande acceptée, bail signé.
- **Spécification de l'API** : `GET /me/applications` et `POST /me/applications/:id/sign` précisés.

## Vérifications

- **Tests d'intégration** : 6 nouveaux.
  - Suivi complet d'une demande, et bail qui commence à l'entrée souhaitée.
  - Signature : case, nom, étranger, double signature, email et journal.
  - Signature gardée à l'activation ; code d'accès seulement après un premier paiement.
  - Pas de signature avant l'acceptation.
- **Tests unitaires web** : 5 nouveaux sur les étapes du suivi et les actions possibles.
- **Parcours dans Chromium, 9 étapes** :
  - Connexion d'un locataire vers `/espace`. Demande en attente, puis acceptée.
  - Signature refusée sans la case puis avec un autre nom, puis réussie. « Bail signé » avec le chèque à l'ordre de CFVSCI.
  - Plus d'annulation après la signature. Code d'accès affiché une fois le bail actif et le chèque reçu.
  - Seconde demande annulée : le box revient sur la page publique. Pas de débordement sur téléphone.
- **Lint, typecheck, prettier** : propres.
- **Base de démonstration** : comptes, demandes, baux, échéances et quittances d'essai supprimés ; les box sont de nouveau libres, sans code.

## Erreurs rencontrées et corrections

1. **Fenêtre d'annulation** : elle prenait le texte de l'autre demande pendant sa fermeture, car la carte passait à la demande suivante. Une carte par demande corrige.
2. **Route de signature** : d'abord `/me/leases/:id/sign`, ramenée à `/me/applications/:id/sign`, celle de la spécification.
3. **Promesse d'un email avec le code** : retirée de « Bail signé », faute d'email.
4. **Parcours** : deux échecs venaient du délai de la première compilation d'une page, pas du site.

## Points ouverts

- **Pièces du candidat** (dépôt, contrôles, RGPD, pièce redemandée) : W9, 2/3.
- **Visites** : W9, 3/3.
- **Email du code d'accès** au premier paiement, et PDF du bail.
- **« Paiements », « Documents », « Compte »** dans l'espace locataire.
