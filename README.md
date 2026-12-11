# Loumybox

Gestion de box de stockage : application mobile propriétaire et locataire (Expo), API (Fastify + Prisma)
et site web (Next.js), dans un monorepo npm. La documentation du projet est dans [`docs/`](docs/) ; le code est résumé dans [`architecture.md`](architecture.md) et l'API dans [`api.md`](api.md).

## Démarrer

Seul Docker est nécessaire :

```sh
docker compose up
```

| Service | Adresse                                         | Rôle                                 |
| ------- | ----------------------------------------------- | ------------------------------------ |
| Site    | http://localhost:3000                           | Next.js, rechargement automatique    |
| API     | http://localhost:4000/health                    | Fastify, rechargement automatique    |
| Base    | `localhost:5432` (loumybox / loumybox)          | PostgreSQL 16                        |
| Mailpit | http://localhost:8025                           | Reçoit les emails, sans rien envoyer |
| MinIO   | http://localhost:9001 (loumybox / loumybox-dev) | Stockage S3 local                    |

Pour surcharger une variable, copier `.env.example` en `.env`.

L'application mobile tourne hors de Docker, sur ton téléphone avec Expo Go :
`cd apps/mobile && npx expo start`, puis scanner le QR code (voir [`apps/mobile`](apps/mobile/README.md)).

## Commandes

Au premier lancement, créer les tables : `docker compose exec api npm run db:deploy`.

| Action                        | Commande                                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Arrêter                       | `docker compose down`                                                                                                         |
| Repartir d'une base vide      | `docker compose down -v` puis `docker compose up`                                                                             |
| Après ajout d'une dépendance  | `docker compose up --build -V` (`-V` : recrée les `node_modules` des conteneurs)                                              |
| Appliquer les migrations      | `docker compose exec api npm run db:migrate`                                                                                  |
| Tests                         | `docker compose run --rm api npm test`                                                                                        |
| Données de démonstration      | `docker compose exec api npm run db:seed`                                                                                     |
| Tests d'intégration (base)    | `docker compose exec api npm run test:db` (base à part `loumybox_test`, créée au besoin : la démonstration n'est pas touchée) |
| Parcours dans un navigateur   | `npm run e2e` (stack lancée ; une fois : `npx -w e2e playwright install chromium`), voir `docs/exemples/tests-bout-en-bout`   |
| Lint, format, types (machine) | `npm run lint`, `npm run format`, `npm run typecheck`                                                                         |

## Comptes de démonstration

Après `npm run db:seed`, tous les comptes ont le mot de passe `demo1234` :

| Compte                                                                                            | Rôle                                      |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `proprietaire@demo.loumybox.fr`                                                                   | Propriétaire d'ABCSCI, associée de CFVSCI |
| `cfvsci@demo.loumybox.fr`                                                                         | Propriétaire de CFVSCI                    |
| `sophie.bernard@demo.loumybox.fr`                                                                 | Locataire (box A07)                       |
| `lucas.moreau@demo.loumybox.fr`                                                                   | Candidat (demande sur le box B18)         |
| `anne.marchand@demo.loumybox.fr`, `marc.lefevre@demo.loumybox.fr`                                 | Associés de CFVSCI (lecture seule)        |
| `nicolas.perrin@demo.loumybox.fr`, `ines.garnier@demo.loumybox.fr`, `paul.vidal@demo.loumybox.fr` | Visiteurs de Box Saint-Michel             |

La démo reprend les maquettes : 37 box sur 2 sites, 29 locataires, les loyers de décembre et les visites de la semaine. Détail : `docs/exemples/donnees-demo`.

## Import de box (Excel ou CSV)

`POST /companies/:companyId/sites/:siteId/units/import`, avec le fichier comme corps de la requête
(`Content-Type` : `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` ou `text/csv`).
Avec `?dryRun=1`, l'API renvoie un aperçu sans rien créer (exemples : [`docs/exemples/prise-en-main`](docs/exemples/prise-en-main/README.md)).

| Colonne (1re ligne) | Obligatoire | Exemple       |
| ------------------- | ----------- | ------------- |
| Référence           | oui         | A07           |
| Loyer (€)           | oui         | 85 ou 85,00 € |
| Surface (m²)        | non         | 6             |
| Dépôt (€)           | non         | 85            |
| Position X / Y      | non         | 3             |

Les en-têtes sont reconnus sans accents ni unités ; les CSV d'Excel (point-virgule, Windows-1252)
sont acceptés. Les lignes valides sont créées, les autres renvoyées avec leur numéro et la raison.
Exemple : `apps/api/src/sites/fixtures/40-box.xlsx`.

## Site web

`http://localhost:3000` : connexion avec un compte de démo, puis l'espace de gestion
(`/gestion/<société>`). Les jetons de l'API ne quittent jamais le serveur Next : ils sont gardés dans des
cookies httpOnly, et la page parle à l'API par le relais `/api/proxy/…`, qui renouvelle la session.

## Envoi de documents

`POST /companies/:companyId/documents?type=LEASE&leaseId=…`, avec le fichier comme corps de la
requête (`Content-Type` : `application/pdf`, `image/jpeg`, `image/png` ou `image/webp`), 10 Mo au
plus. Rattachements facultatifs : `siteId`, `unitId`, `leaseId`, `tenantId` ; un bail donne son box,
son site et son locataire. Les pièces d'identité et justificatifs de domicile sont chiffrés sur le
disque (dossier `FILES_DIR`, `apps/api/data/files` en développement) ; le fichier se télécharge
par `GET /companies/:companyId/documents/:documentId/file`.

## Organisation

```
apps/
├── api/      → Fastify + Prisma
├── web/      → Next.js (back-office et page publique, phase 3)
└── mobile/   → Expo : app propriétaire et locataire
packages/
├── shared/   → schémas Zod, types, constantes (statuts, rôles)
└── config/   → réglages ESLint, Prettier, TypeScript
```

Notes :

- L'API tourne directement avec Node 22 (`node src/server.ts`, types effacés à l'exécution) : pas de
  compilation, mais seulement du TypeScript « effaçable » (pas d'`enum`, imports en `.ts`).
- Les conteneurs de développement tournent avec l'utilisateur `node` (uid 1000), pour que les fichiers
  créés dans le dépôt appartiennent à l'utilisateur de la machine.
- `.npmrc` fixe `legacy-peer-deps=false` : le lockfile est le même sur toutes les machines, en Docker et en CI.
