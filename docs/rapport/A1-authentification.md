# Rapport — A1 : authentification JWT et contrôle des rôles par société

- **Issue** : #14
- **Branche** : `feat/a1-auth`, construite sur `feat/m4-seed` (#54)
- **Statut** : terminé

## Critère de fin

> Chaque route refuse un utilisateur sans le bon rôle ; tests automatiques pour les 4 rôles.

**Atteint.**

- **Chaque route** déclare son accès dans `config.access` : `'public'`, `'user'` (« Tous » dans la spécification) ou la liste des rôles de société autorisés. Une route sans déclaration **empêche l'API de démarrer**, et une liste de rôles sur une route sans `:companyId` aussi. Aucune route ne peut donc être ouverte par oubli (2 tests).
- **4 rôles testés** (OWNER, MANAGER, PARTNER, locataire), plus un membre d'une autre société et un visiteur sans jeton, sur les trois niveaux d'accès de la spécification :

| Route réservée à | OWNER | MANAGER | PARTNER | Locataire | Autre société | Sans jeton |
| --- | --- | --- | --- | --- | --- | --- |
| OWNER | 200 | 403 | 403 | 404 | 404 | 401 |
| OWNER, MANAGER | 200 | 200 | 403 | 404 | 404 | 401 |
| OWNER, MANAGER, PARTNER | 200 | 200 | 200 | 404 | 404 | 401 |
| Tout utilisateur connecté | 200 | 200 | 200 | 200 | 200 | 401 |

Le locataire et le membre d'une autre société reçoivent **404** et non 403 : la spécification demande de ne pas révéler qu'une société existe à qui n'en est pas membre.

## Ce qui a été livré

| Route | Accès | Effet |
| --- | --- | --- |
| `POST /auth/register` | public | Crée un compte (règle du mot de passe, acceptation des conditions), renvoie les jetons |
| `POST /auth/login` | public | Renvoie un jeton d'accès (15 min) et un jeton de renouvellement (30 jours) |
| `POST /auth/refresh` | public | Renouvelle les deux jetons ; l'ancien jeton de renouvellement est invalidé |
| `POST /auth/logout` | utilisateur | Invalide le jeton de renouvellement |
| `GET /me` | utilisateur | Profil, sociétés avec le rôle dans chacune, indicateur locataire |
| `GET /companies/:companyId` | OWNER, MANAGER, PARTNER | Détail de la société et rôle de l'utilisateur (sans IBAN : A2 et A6) |

- **Mots de passe** : Argon2id (`@node-rs/argon2`, livré précompilé pour x86 et ARM64). Un email inconnu prend le même temps qu'un mauvais mot de passe et reçoit le même message.
- **Jetons de renouvellement** : 256 bits aléatoires, stockés hachés (SHA-256) dans une nouvelle table `Session`. Rotation à chaque renouvellement ; si un jeton déjà utilisé revient (vol possible), **toutes les sessions** de l'utilisateur sont fermées.
- **Limitation** : 10 tentatives par 15 minutes et par adresse IP sur l'inscription, la connexion et le renouvellement ; 300 requêtes par minute par utilisateur connecté (sinon par adresse IP) sur toute l'API.
- **Erreurs** : toujours `{ "error": { "code", "message", "details"? } }`, messages en français, codes listés dans `packages/shared/src/errors.ts`.
- **Validation** : schémas Zod de `packages/shared` (`registerSchema`, `loginSchema`, `refreshSchema`), réutilisables par le site et le mobile.
- **Comptes de démo** : mot de passe `demo1234` (README).
- **Production** : l'API refuse de démarrer sans `JWT_SECRET` (vérifié sur l'image `prod`).

## Tests

- `packages/shared` : 8 tests sur la règle du mot de passe, l'email normalisé, les conditions d'utilisation.
- `app.test.ts` (sans base) : route sans `config.access` refusée au démarrage, rôles sans `:companyId` refusés, 401 et 404 au format standard, validation Zod.
- `access.db.test.ts` : la matrice ci-dessus, jeton expiré (`TOKEN_EXPIRED`), signature modifiée, `GET /companies/:companyId`.
- `auth.db.test.ts` : inscription (haché Argon2id, date d'acceptation), email déjà pris, connexion insensible à la casse, même message pour email inconnu et mauvais mot de passe, rotation, détection de réutilisation, jeton expiré, déconnexion, `/me`, blocage de la 11e tentative (429).
- Total : 53 tests d'intégration et 23 tests unitaires, tous au vert.

## Écarts avec les documents

| Écart | Raison |
| --- | --- |
| Nouvelle table `Session` (migration `20261209123250_sessions`) | Le modèle de données n'a pas de table pour les jetons de renouvellement ; il en faut une pour « invalider le jeton de renouvellement » (`/auth/logout`). **À ajouter au document Modèle de données** |
| Nouvelles dépendances : `@fastify/jwt`, `@fastify/rate-limit`, `@node-rs/argon2`, `fastify-plugin` | La charte cite JWT, Argon2 et la limitation des requêtes sans nommer de bibliothèque. **À inscrire dans le tableau de la charte technique** (règle : aucune librairie hors du tableau) |
| Règle du mot de passe et acceptation des conditions faites ici | Prévues dans V1 (#44) ; nécessaires dès l'inscription. Reste pour V1 : mot de passe oublié, réinitialisation et écrans |

## Erreurs rencontrées et corrections

| # | Erreur | Cause | Correction |
| --- | --- | --- | --- |
| 1 | `docker compose up --build` (commande de la charte après l'ajout d'une dépendance) : l'API ne démarre plus, `@node-rs/argon2` introuvable | Compose garde les volumes anonymes d'un conteneur à l'autre : l'ancien `node_modules` masque celui de la nouvelle image | `docker compose up --build -V` (`--renew-anon-volumes`), vérifié ; README mis à jour. **La charte technique est à corriger** |
| 2 | 2 tests unitaires échouaient (« Cannot read properties of undefined (reading 'family') ») | Les routes de test étaient ajoutées directement sur l'application, avant le chargement des plugins (contrôle d'accès compris) | Routes de test déclarées dans un plugin, comme les vraies routes |
| 3 | Erreur de type dans un test (`iat` inconnu dans le jeton) | Objet littéral contrôlé contre le type `{ sub }` du jeton | Objet passé par une variable ; le type du jeton n'est pas élargi |

## Pour la suite

- A2 (#15) : sociétés, membres et invitations s'appuient sur `config.access` et `request.membership`.
- Le site (NextAuth, d'après la charte) et le mobile utiliseront `/auth/login` et `/auth/refresh`.
