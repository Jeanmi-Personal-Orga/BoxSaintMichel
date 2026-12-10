# Rapport A6 — Documents : envoi, stockage chiffré, téléchargement contrôlé

Issue #19 · Branche `feat/a6-documents`

## Critère de fin

> Un fichier n'est téléchargeable que par les personnes autorisées ; les pièces d'identité sont chiffrées.

**Atteint.** 20 tests d'intégration contre la vraie base vérifient chaque point :

- **Chiffrement** : sur le disque, une pièce d'identité ne contient plus rien du fichier d'origine. Elle se déchiffre avec la clé `ENCRYPTION_KEY`, et l'API la renvoie identique au fichier envoyé.
- **Droits** :
  - Propriétaire et gestionnaire : ils voient et téléchargent tous les documents de leur société.
  - Associé : il ne voit ni les pièces personnelles ni les pièces des candidats, même avec l'identifiant exact du document.
  - Locataire et personne extérieure à la société : réponse 404, qui ne dit même pas si la société existe.
- **Journal** : chaque téléchargement d'une pièce personnelle y est inscrit.
- **Tests vérifiés** : j'ai cassé le code exprès cinq fois. J'ai retiré le chiffrement, ouvert les pièces à l'associé, retiré la lecture du vrai type de fichier, retiré l'inscription au journal et retiré l'effacement des fichiers. À chaque fois, au moins un test est passé au rouge. J'ai ensuite remis le code.

## Ce qui a été fait

| Route | Accès | Effet |
| --- | --- | --- |
| `GET /companies/:id/documents` | tous les rôles | Documents, filtrables par site, box, bail, locataire ou type. L'associé n'y voit pas les pièces personnelles |
| `POST /companies/:id/documents` | propriétaire, gestionnaire | Envoi d'un PDF ou d'une photo (JPEG, PNG, WebP), 10 Mo au plus, avec son type et son rattachement |
| `GET /companies/:id/documents/:documentId/file` | selon le type | Téléchargement après contrôle des droits |
| `DELETE /companies/:id/documents/:documentId` | propriétaire, gestionnaire | Supprime le document et son fichier. Inscrit au journal |

- **Envoi** : le corps de la requête est le fichier lui-même, comme pour l'import de box (A3). Le type et le rattachement passent dans l'adresse. L'app pourra envoyer une photo directement, sans former de requête multipart.
- **Rattachement** :
  - Un bail donne son box, son site et son locataire. Un box donne son site.
  - Un rattachement incohérent est refusé, par exemple un box qui n'est pas sur le site indiqué.
  - Un rattachement à une autre société est refusé aussi.
  - Sans rattachement, le document appartient à la société.
- **Type réel du fichier** : l'API le lit dans les premiers octets du fichier, sans croire le client. Une page HTML envoyée comme « PDF » est refusée. Le type renvoyé au téléchargement est celui-là.
- **Pièces chiffrées** : pièce d'identité, RIB et justificatif de domicile. Elles sont chiffrées en AES-256-GCM avec la clé déjà utilisée pour les codes d'accès (charte technique).
- **Téléchargement protégé** :
  - Le fichier est toujours enregistré par le navigateur, jamais affiché.
  - Rien n'est mis en cache.
  - Le navigateur ne peut ni deviner le type ni exécuter de script.
- **Stockage** : un dossier sur le disque, qui sera le volume persistant de l'API sur le SSD du Raspberry Pi (charte technique).
  - Le dossier est réglé par `FILES_DIR`, `/data/files` dans l'image de production.
  - Le nom du fichier est aléatoire, sans nom de personne. Il est écrit d'un coup : jamais de fichier à moitié écrit.
  - Seule l'API peut lire les fichiers (droits 600).
- **Tâche quotidienne « nettoyage RGPD »**, à 4 h comme le prévoit la spécification. Elle supprime les documents dont la date `deleteAfter` est passée : 3 mois après la fin du bail, 30 jours après une demande close. La relancer ne fait rien de plus.
- **Société supprimée** : ses fichiers sont effacés avec elle.
- **Quittances protégées** : elles ne peuvent pas être supprimées ni envoyées à la main. L'API les produira elle-même (P3).
- **Paquet partagé** :
  - Types de documents avec leurs libellés français.
  - Formats acceptés et taille maximale.
  - Schémas de l'envoi et de la liste.
  - Deux codes d'erreur : `FILE_TOO_LARGE` et `DOCUMENT_PROTECTED`.

## Erreurs trouvées et corrigées

1. **Fichiers oubliés à la suppression d'une société.** La base supprime les documents avec la société, mais leurs fichiers restaient sur le disque, pièces d'identité comprises. Les fichiers sont maintenant effacés une fois la suppression validée, et un test le vérifie.
2. **Ordre de suppression.** Si la base est effacée avant le fichier et que la suppression du fichier échoue, une pièce d'identité reste sur le disque sans plus aucune trace dans la base : on ne la retrouve plus. Le fichier part donc en premier. Si la base échoue ensuite, la ligne reste et la tâche du lendemain termine la suppression. Un test vérifie ce cas.
3. **Messages des formats refusés.** Un fichier trop lourd ou d'un format non prévu renvoyait un message technique en anglais de Fastify, avec le code `VALIDATION_ERROR`. Il renvoie maintenant `FILE_TOO_LARGE` (413) ou `UNSUPPORTED_MEDIA_TYPE` (415), avec un message en français. L'import de box (A3) en profite aussi.
4. **Lecture d'une clé invalide.** La lecture d'un fichier par une clé invalide levait l'erreur tout de suite au lieu de la renvoyer comme les autres échecs. Le test du stockage l'a montré. C'est corrigé.
5. **Rapport A5** : il annonçait la création des échéances mensuelles avec A6. Elle se fait avec P1. Le rapport est corrigé.

## Questions pour toi

- **Justificatif de domicile** : je l'ai traité comme la pièce d'identité. Il est chiffré et caché à l'associé, parce qu'il donne l'adresse d'un particulier. La spécification ne cite que la pièce d'identité. Garde-t-on cette règle ?

## Points d'attention

- **Pièces des candidats** : elles seront déposées par le parcours candidat (V3, `POST /me/applications/:id/documents`), avec la vérification de netteté et d'expiration. Les routes d'A6 les listent, les téléchargent et les suppriment déjà, et elles passent par le même stockage.
- **Sauvegarde du dossier de fichiers** : la charte prévoit une sauvegarde chaque nuit vers un stockage S3. Elle sera à configurer dans Dokploy, avec le volume `/data/files` (tâche #6). Les pièces y arrivent déjà chiffrées.
- **Clé de chiffrement** : il faut la garder hors du Raspberry Pi, par exemple dans un gestionnaire de mots de passe. Sans elle, une sauvegarde ne permet pas de relire les pièces.
- **Compression des photos** : elle se fera dans l'app avant l'envoi, comme le prévoit la charte. L'API n'accepte que des fichiers de 10 Mo au plus.

## Vérifications

- Lint, format, types et `npm audit` (0 alerte) : OK.
- Tests d'intégration dans Docker : 135, dont 20 nouveaux. Tests unitaires : 47 (API, dont 7 nouveaux pour le chiffrement des fichiers, le stockage et la lecture du type), 16 (partagé), 13 (mobile).
- Essai sur l'API Docker avec le compte de démo :
  - Une pièce d'identité PDF a été envoyée. Sur le disque, le fichier est chiffré et seule l'API peut le lire.
  - Le téléchargement redonne le même fichier, octet pour octet.
  - Après suppression, le fichier n'est plus sur le disque.
