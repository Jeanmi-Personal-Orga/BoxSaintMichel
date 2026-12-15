# Architecture de Loumybox

Vue d'ensemble du code tel qu'il est dans le dépôt. Les choix et leurs raisons sont dans la [Charte technique](docs/Loumybox%20—%20Charte%20technique.md), et les données dans le [Modèle de données](docs/Loumybox%20—%20Modèle%20de%20données.md). Les routes et les droits sont résumés dans [`api.md`](api.md).

## Stack

| Couche     | Technologie                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| Langage    | TypeScript strict partout                                                                            |
| Web        | Next.js 15 (App Router), React 19, React Query, Tailwind CSS 4, shadcn/ui                            |
| API        | Fastify 5, JWT (`@fastify/jwt`), limitation de débit, mots de passe en Argon2                        |
| Données    | PostgreSQL, Prisma 6                                                                                 |
| Validation | Zod 4, schémas partagés dans `packages/shared`                                                       |
| Emails     | Nodemailer (SMTP, DKIM). Mailpit en développement                                                    |
| Documents  | PDF des quittances avec PDFKit. Pièces des candidats et documents chiffrés en AES-256-GCM sur disque |
| Tests      | Vitest (unitaires et en base), Playwright (parcours de bout en bout)                                 |
| Conteneurs | Docker, Docker Compose en développement, Dokploy sur Raspberry Pi 4 en production                    |
| Mobile     | Expo et React Native (`apps/mobile`, en pause jusqu'à la fin du web)                                 |

## Le dépôt

```
apps/
  api/         API Fastify
    prisma/      schéma et migrations
    src/routes/  une route par domaine (sites, baux, paiements…), avec ses tests en base
    src/auth/    jetons, mots de passe, contrôle des droits
    src/jobs/    planificateur des tâches quotidiennes
    src/emails/  modèles d'emails, mise en page, envoi
    src/files/   stockage chiffré des documents
    src/seed/    données de démonstration
  web/         site Next.js
    src/app/gestion/[companyId]/  espace propriétaire
    src/app/espace/               espace locataire et candidat
    src/app/sites/[slug]/         page publique d'un site
    src/app/api/proxy/            relais vers l'API, avec les jetons des cookies
    src/server/                   session, cookies
  mobile/      application Expo (en pause)
packages/
  shared/      schémas Zod, types, constantes et thème communs
e2e/           parcours Playwright
docs/          documents du projet, exemples et rapports de tâches
```

## Parcours d'une requête

```
navigateur ──► Next.js (web :3000) ──► /api/proxy/… ──► API Fastify (:4000) ──► PostgreSQL
                    │ cookies httpOnly                        ├──► fichiers chiffrés (disque)
                    └ pages rendues côté serveur              ├──► SMTP (emails)
                                                              └──◄ webhook des emails reçus
```

1. **Session web** : la page ne voit jamais les jetons. Les routes `/api/session/login`, `register`, `logout` et `password` du serveur Next appellent l'API et rangent les jetons dans des cookies httpOnly. Le relais `/api/proxy/…` ajoute le jeton d'accès, le renouvelle une fois s'il a expiré, et refuse les requêtes d'un autre site (CSRF).
2. **Droits** : avant chaque route, `src/auth/access.ts` lit le jeton puis, pour une route de société, l'adhésion de l'utilisateur. Une route sans règle d'accès empêche l'API de démarrer.
3. **Validation** : le corps passe par le schéma Zod de `packages/shared`. Le même schéma valide les formulaires du web.
4. **Données** : Prisma, avec une transaction dès qu'une action touche plusieurs tables (accepter une demande crée le bail et réserve le box).
5. **Effets** : emails envoyés après la transaction, au nom de la société. Les fichiers sont chiffrés avant d'être écrits.

L'application mobile appellera la même API directement, avec un jeton `Bearer`.

## Deux domaines (W22)

Une seule application `apps/web` sert `loumybox.fr` (site public et espace locataire) et `app.loumybox.fr` (espace de gestion, jamais indexé, derrière Cloudflare Access pendant la bêta). Le middleware range chaque page sur son domaine et redirige une page demandée au mauvais endroit (`src/lib/domains.ts`). Il ajoute aussi `X-Robots-Tag: noindex` sur `app.` et sert son `robots.txt`. Les cookies de session valent pour les deux domaines (`SESSION_COOKIE_DOMAIN`). Sans `PUBLIC_ORIGIN` ni `APP_ORIGIN`, le site garde un seul domaine. Détail et mise en place : `docs/exemples/domaines/README.md`.

## Tâches quotidiennes

L'API lance elle-même ses tâches à l'heure de Paris (`src/jobs/scheduler.ts`), sans bibliothèque ni service externe. Elle crée les échéances, passe les loyers en retard, relance, expire les demandes, termine les baux, applique les durées RGPD et rappelle les visites. Le détail est dans `api.md`.

## Sécurité

- **Mots de passe** : Argon2.
- **Jetons** : jeton d'accès de 15 minutes. Jeton de renouvellement de 30 jours, gardé haché en base et remplacé à chaque usage.
- **Données sensibles** : codes d'accès des box et pièces des candidats sont chiffrés en AES-256-GCM. La clé est hors de la base (`ENCRYPTION_KEY`).
- **Fichiers** : type vérifié par son contenu, pas par son extension. Ils sont servis par l'API après le contrôle des droits.
- **Limites** : 300 requêtes par minute ; 10 tentatives de connexion par 15 minutes.
- **Seed** : il refuse de tourner en production.

## Environnements

|           | Développement                                                                                                                | Production                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Lancement | `docker compose up` : db, api, web, mailpit, et minio (stockage S3 prévu pour les sauvegardes, pas encore utilisé par l'API) | Images Docker ARM64 déployées par Dokploy sur le Raspberry Pi                                |
| Emails    | Mailpit, http://localhost:8025                                                                                               | Service SMTP choisi (ticket #5), avec SPF, DKIM et DMARC                                     |
| Accès     | localhost                                                                                                                    | Tunnel Cloudflare, sans port ouvert ; `loumybox.fr` et `app.loumybox.fr` (Cloudflare Access) |
| Données   | `npm run db:seed` : démo des maquettes                                                                                       | Sauvegardes hors du site                                                                     |

## Vérifications à chaque PR

La CI (GitHub Actions, `.github/workflows/ci.yml`) a deux jobs :

- **check** : audit des dépendances, schéma Prisma, lint, Prettier, types, tests unitaires, export de l'application mobile ;
- **compose** : démarre la stack Docker, applique les migrations et vérifie qu'il n'en manque pas, lance le seed, les tests en base, puis les parcours Playwright.

La branche `main` ne reçoit que des PR vertes.
