# Loumybox

Gestion de box de stockage : application mobile propriétaire et locataire (Expo), API (Fastify + Prisma)
et site web (Next.js), dans un monorepo npm. La documentation du projet est dans [`docs/`](docs/).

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

## Commandes

Au premier lancement, créer les tables : `docker compose exec api npm run db:deploy`.

| Action                        | Commande                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Arrêter                       | `docker compose down`                                                            |
| Repartir d'une base vide      | `docker compose down -v` puis `docker compose up`                                |
| Après ajout d'une dépendance  | `docker compose up --build -V` (`-V` : recrée les `node_modules` des conteneurs) |
| Appliquer les migrations      | `docker compose exec api npm run db:migrate`                                     |
| Tests                         | `docker compose run --rm api npm test`                                           |
| Données de démonstration      | `docker compose exec api npm run db:seed`                                        |
| Tests d'intégration (base)    | `docker compose exec api npm run test:db` (efface la base, comme le seed)        |
| Lint, format, types (machine) | `npm run lint`, `npm run format`, `npm run typecheck`                            |

## Comptes de démonstration

Après `npm run db:seed`, tous les comptes ont le mot de passe `demo1234` :

| Compte                            | Rôle                                      |
| --------------------------------- | ----------------------------------------- |
| `proprietaire@demo.loumybox.fr`   | Propriétaire d'ABCSCI, associée de CFVSCI |
| `cfvsci@demo.loumybox.fr`         | Propriétaire de CFVSCI                    |
| `sophie.bernard@demo.loumybox.fr` | Locataire (box A07)                       |
| `lucas.moreau@demo.loumybox.fr`   | Candidat (demande sur le box B18)         |

## Organisation

```
apps/
├── api/      → Fastify + Prisma
├── web/      → Next.js (back-office et page publique, phase 3)
└── mobile/   → Expo (tâche B1)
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
