# W9 (2/3) — Pièces du candidat : dépôt, contrôles, RGPD, pièce redemandée

Branche `feat/w9-pieces`, partie de `feat/w9-espace-candidat` (W9 1/3, #89). Ticket #72, deuxième critère : « Dépôt des pièces avec contrôle de netteté et d'expiration, encadré RGPD ; pièce redemandée ». Équivalent web de V3 (#46) et V4 (#47).

## Ce qui a été fait

### Site web

| Page | Comportement |
| --- | --- |
| Site (propriétaire) | Nouvelle section « Pièces demandées aux candidats ». La pièce d'identité est toujours demandée. Le justificatif de domicile, l'attestation d'assurance et le Kbis s'activent un par un, « Avant la décision » ou « Avant l'entrée ». |
| `/espace/demandes/<id>/pieces` | Maquette « Web / E / 04 », dans l'espace candidat. Une ligne par pièce avec Importer, Remplacer et Retirer. Encadré « Vos documents et vos données » avec l'accord à cocher. À côté : « Votre demande » et ce qui manque encore. |
| `/espace` | Alerte « Il manque : … » ou « … vous redemande : … » avec « Envoyer mes pièces ». Carte « Pièces transmises » (maquette E / 07). |
| Demande (propriétaire) | Une ligne par pièce demandée : reçue ou non, date de validité, téléchargement, « Valider » et « Redemander ». La fenêtre « Redemander » demande un motif et un message facultatif. |
| Demande envoyée (W8) | Étape « Vos pièces » et bouton « Envoyer mes pièces » quand le site en demande. |

**Contrôles avant l'envoi** : format et taille. Pour une photo, la netteté est mesurée dans le navigateur ; si elle est floue, l'envoi est refusé avec un conseil. Pour la pièce d'identité, la date de validité est exigée et ne peut pas être passée. L'accord RGPD est demandé avant le premier envoi.

### API

- **Pièces demandées par site** : `GET` et `PUT /companies/:id/sites/:id/document-requirements`. La liste figure aussi sur la page publique du site (`documents`).
- **`POST /me/applications/:id/documents`** : dépôt ou remplacement d'une pièce.
  - Refusé sans accord, avec une date passée, ou pour une pièce non demandée ou déjà validée.
  - Pièce chiffrée selon son type. Une pièce redemandée passe en FULFILLED.
- **`DELETE /me/applications/:id/documents/:id`** : retrait d'une pièce pas encore validée.
- **`POST /companies/:id/documents/:id/validate`** et **`POST /companies/:id/applications/:id/document-requests`** : validation, et nouvelle demande avec motif, message et délai de 7 jours, avec un email au candidat.
- **Tâche de 3 h** : une pièce redemandée sans réponse au bout de 7 jours annule la demande et libère le box.
- **Suivi** : `GET /me/applications` et le détail d'une demande côté propriétaire donnent les pièces demandées, déposées et redemandées.
- **Migration** `20261211190000_application_documents_consent` : ajoute `Application.documentsConsentAt`.

## Captures

| Maquette | Site |
| --- | --- |
| ![maquette](W9/maquette-vos-documents.png) | ![vos pièces](W9/pieces-4-vos-pieces.png) |

Autres :

- **Candidat** : [mon box, pièces manquantes](W9/pieces-2-mon-box-pieces-manquantes.png), [photo floue](W9/pieces-3-photo-floue.png), [pièce redemandée](W9/pieces-7-piece-redemandee.png), [téléphone](W9/pieces-telephone.png).
- **Propriétaire** : [réglages du site](W9/pieces-1-reglages-site.png), [redemander](W9/pieces-5-redemander.png), [pièces côté propriétaire](W9/pieces-6-pieces-proprietaire.png).

Écarts voulus avec la maquette :

- **Dans l'espace candidat, pas dans le tunnel** : la maquette met « Vos documents » en étape 3 du tunnel. Mais une pièce se rattache à une demande, qui n'existe qu'à la fin du tunnel. La page « Vos pièces » reprend donc la maquette juste après l'envoi : « Envoyer mes pièces » est le premier bouton de « Demande envoyée ».
- **Pas de RIB** : aucune donnée bancaire pendant la bêta. Il arrive avec le prélèvement.
- **Pas de nom de fichier affiché** : il n'est pas gardé. La ligne donne la date d'envoi, la taille et la validité.

## Documentation et exemples

- [`docs/exemples/pieces-candidat/README.md`](../exemples/pieces-candidat/README.md) : pages et règles.
- **Exemples** : 14 réponses JSON réelles, l'email « Une pièce est à renvoyer », et les fichiers de test (photo nette, photo floue, PDF).
- **Spécification de l'API** : routes des pièces précisées, route de retrait ajoutée.

## Vérifications

- **Tests d’intégration** : 197 réussis, dont 6 nouveaux ; deux anciens tests mis à jour (liste `documents` de la page publique, « Validez-la » au singulier).
  - Pièces demandées : associé refusé, RIB refusé, liste sur la page publique.
  - Refus au dépôt : sans accord, sans date, date passée, pièce non demandée, mauvais format, autre compte.
  - Dépôt : fichier chiffré, accord gardé, remplacement sans doublon avec l'ancien fichier supprimé, retrait.
  - Revue : validation, nouvelle demande avec email, acceptation bloquée, renvoi qui clôt la demande de pièce, acceptation ensuite.
  - Délai de 7 jours dépassé : demande annulée et box libéré.
- **Tests unitaires web** : 5 nouveaux, sur la netteté (texte net, dégradé flou, image unie) et l'état des pièces.
- **Parcours dans Chromium, 10 étapes, sans erreur** :
  - Réglages du site par le propriétaire. Pièces manquantes signalées dans l'espace.
  - Photo floue refusée, pièce expirée refusée, accord exigé, puis pièce d'identité et justificatif envoyés.
  - Le propriétaire valide l'une et redemande l'autre. Le candidat voit la demande et renvoie la pièce. Tout est validé, « Accepter » est possible.
  - Pas de débordement sur téléphone.
- **Lint, typecheck, prettier** : propres.
- **Base de démonstration** : comptes, demandes, pièces et fichiers d'essai supprimés ; les réglages du site sont remis par défaut.

## Erreurs rencontrées et corrections

1. **Message d'acceptation bloquée** : « 1 pièce n'est pas validée. Validez-les… » devient « Validez-la » au singulier.
2. **Sous-titre de la demande** en minuscule sans date d'entrée (« paiement par chèque ») : mis en majuscule.
3. **Parcours** : les échecs venaient du script. Il remplissait le formulaire avant la fin du chargement de la page, et cherchait l'apostrophe typographique alors que les libellés des types de pièces ont l'apostrophe droite.

## Points ouverts

- **Le délai de 7 jours d'une demande court depuis son envoi.** Une pièce redemandée le 6e jour donne 7 jours au candidat, mais la demande elle-même expire le 7e. Il faudra prolonger la demande tant qu'une pièce est redemandée.
- **Une pièce exigée jamais envoyée ne bloque pas l'acceptation.** Seule une pièce déposée et pas validée la bloque. Le propriétaire peut avoir reçu la pièce sur papier ; candidat et propriétaire voient la pièce comme manquante.
- **Visites** : W9, 3/3.
- **Apostrophes des libellés** des types de pièces (`DOCUMENT_TYPE_LABELS`) : droites, alors que l'interface utilise l'apostrophe typographique.
