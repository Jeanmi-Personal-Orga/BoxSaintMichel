# Rapport — M1 : monorepo et Docker Compose de développement

- **Issue** : #10
- **Pull request** : #52 (branche `feat/m1-monorepo`)
- **Statut** : terminé, en attente de merge

## Critère de fin

> `docker compose up` lance base, API, site, Mailpit et MinIO sur une machine neuve.

**Atteint.** Après un build sans cache et `docker compose up --wait`, les cinq services sont sains :

| Service | Vérification | Résultat |
| --- | --- | --- |
| db | `pg_isready` | sain |
| api | `GET /health` | `{"status":"ok","database":"up"}` (200) |
| web | page d'accueil | « API : ok (base joignable) » |
| mailpit | `localhost:8025` | 200 |
| minio | `localhost:9000/minio/health/live`, console `localhost:9001` | 200 |

La CI rejoue ce scénario à chaque pull request (job `compose`).

## Ce qui a été livré

- Monorepo npm : `apps/api` (Fastify 5, Prisma 6), `apps/web` (Next.js 15, Tailwind 4), `apps/mobile` (emplacement réservé pour B1), `packages/shared` (Zod, rôles, statuts des box), `packages/config` (ESLint, Prettier, TypeScript strict).
- `docker-compose.yml` conforme à la charte technique, avec healthchecks sur l'API et le site.
- Dockerfiles en plusieurs étapes : cible `dev` pour Compose, cible `prod` pour Dokploy (`prisma migrate deploy` au démarrage de l'API).
- CI GitHub Actions : `npm audit`, lint, format, types, tests, puis stack Docker complète.
- 4 tests Vitest : schéma de `/health` et réponses 200 / 503 de l'API.

## Erreurs rencontrées et corrections

| # | Erreur | Cause | Correction |
| --- | --- | --- | --- |
| 1 | `npm ci` refusé dans Docker : « lock file's picomatch@2.3.2 does not satisfy picomatch@4.0.7 » | Le `~/.npmrc` de la machine contient `legacy-peer-deps = true` : le lockfile généré ignorait les dépendances pairs, Docker et la CI les calculent | `.npmrc` dans le projet avec `legacy-peer-deps=false`, lockfile régénéré |
| 2 | Vitest : « Cannot find package 'vite' » | Même cause : Vite est une dépendance pair de Vitest 5, non installée avec `legacy-peer-deps` | Vite ajouté en dépendance de développement à la racine |
| 3 | `npm ci` refusé avec `--workspace` dans les Dockerfiles | Le lockfile couvre tous les workspaces : il faut tous les `package.json` | Les Dockerfiles copient les `package.json` de tous les workspaces |
| 4 | `pull access denied for minio/minio` | MinIO a retiré son image officielle de Docker Hub (fin 2025) | Image `cgr.dev/chainguard/minio:latest` : même logiciel, empaqueté par Chainguard |
| 5 | Fichiers appartenant à root dans le dépôt (`apps/web/.next`, `next-env.d.ts`) | Les conteneurs de dev tournaient en root sur un dossier monté | Conteneurs lancés avec l'utilisateur `node` ; volume `.next` supprimé ; `next-env.d.ts` ignoré par Git |
| 6 | Uid 1000 codé en dur : sur une machine où l'utilisateur a un autre uid (runner GitHub : 1001), `next dev` ne peut pas écrire | L'utilisateur `node` de l'image a l'uid 1000 | Arguments de build `HOST_UID` / `HOST_GID` (1000 par défaut), passés par la CI ; vérifié avec un uid 1001 |
| 7 | `npm audit` : 6 alertes (5 hautes, 1 modérée) | `postcss` 8.4.31 embarqué par Next 15 ; `effect` et `deepmerge-ts` embarqués par le CLI Prisma 6 | `overrides` npm vers les versions corrigées (`postcss` 8.5.34, `effect` 3.22.6, `deepmerge-ts` 8.0.2), sans monter Next ni Prisma de version majeure. `npm audit` : 0 alerte ; Prisma (`generate`, `migrate`) et `next build` vérifiés ; la CI échoue désormais sur toute alerte haute |
| 8 | `npm run lint` échoue sur la machine (`triple-slash-reference` dans `apps/web/next-env.d.ts`), mais passe en CI | Fichier généré par `next dev` / `next build`, absent en CI | `next-env.d.ts` exclu du lint |

## Écarts avec la charte technique

- **MinIO** : image Chainguard au lieu de `minio/minio` (voir erreur 4). Seule l'étiquette `latest` est publiée gratuitement.
- **Vite** : ajouté, requis par Vitest.
- **Exécution de l'API** : `node src/server.ts`, les types étant effacés par Node 22. Aucun outil de compilation ajouté, mais le code de l'API et de `packages/shared` doit rester du TypeScript « effaçable » (pas d'`enum` TypeScript, imports en `.ts`). Les `enum` Prisma ne sont pas concernés.

## Limites connues

- Si `apps/api/node_modules` ou `apps/web/node_modules` n'existent pas sur la machine, Docker les crée vides et au nom de root (points de montage des volumes). Aujourd'hui aucune dépendance n'est imbriquée dans ces dossiers, donc sans effet ; à surveiller si un `npm install` sur la machine en a besoin un jour.
- `apps/mobile` n'est qu'un emplacement : le projet Expo est créé par B1 (#27).
- `docker-compose.prod.yml`, cité par la charte pour tester les images de production, n'est pas encore écrit ; les images `prod` ont été testées à la main.

## Pour la suite

- M2 (#11) : schéma Prisma complet et première migration.
- M3 (#12) : fermée comme sans objet, les données du prototype étaient toutes fictives (voir le rapport M2).
