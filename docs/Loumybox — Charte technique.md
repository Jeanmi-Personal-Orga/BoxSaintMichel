# Loumybox — Charte technique

## Stack

Loumybox est écrit entièrement en TypeScript, avec React pour toutes les interfaces (Next.js sur le web, React Native avec Expo sur mobile), dans un monorepo npm avec trois applications qui partagent les mêmes types et schémas de validation. L'ensemble est hébergé sur un Raspberry Pi 4 géré par Dokploy ; seule l'application mobile est compilée dans le cloud Expo.

| Couche | Technologie | Rôle |
| --- | --- | --- |
| Langage | TypeScript (mode strict) | Tout le code : web, mobile, API, scripts |
| Web | Next.js 15 (App Router), React 19 | Back-office propriétaire, page publique de réservation et espace locataire web |
| Interface web | Tailwind CSS 4, shadcn/ui, lucide-react | Composants et charte graphique |
| Mobile | Expo et React Native | Application propriétaire et portail locataire (iOS et Android) |
| Interface mobile | NativeWind, lucide-react-native, expo-font | Mêmes tokens que le web |
| API | Fastify 5 | API REST unique pour le web et le mobile |
| Validation | Zod | Schémas partagés entre API, web et mobile |
| Base de données | PostgreSQL, via Prisma 6 | Données métier, migrations |
| Authentification | JWT (API et mobile) ; sur le web, jetons gardés par le serveur Next dans des cookies httpOnly, relais `/api/proxy` | Connexion, rôles par société |
| Emails | Nodemailer vers un service d'envoi externe | Invitations, quittances, relances |
| Conteneurs | Docker, Dockerfile par application | Développement et tests en local (Docker Compose), images déployées par Dokploy |
| Hébergement | Raspberry Pi 4 avec Dokploy (Traefik, Docker Swarm) | Web, API, base de données, fichiers |
| CI/CD | GitHub Actions | Lint, tests, build des images ARM64 |
| Mobile (builds) | Expo EAS Build et EAS Update | Distribution bêta, mises à jour |

Règle : aucune nouvelle librairie ou technologie n'est ajoutée sans être inscrite dans ce tableau.

## Architecture

Le site, l'API, la base de données et les fichiers tournent sur le Raspberry Pi sous Dokploy ; Internet y accède par un tunnel Cloudflare, sans ouvrir de port sur la box.

&#91;embedded content: hébergement · Raspberry Pi 4 avec Dokploy\]

L'application mobile et le navigateur passent par le même chemin. Les sauvegardes partent hors de la maison, et l'administration (Dokploy, SSH) se fait uniquement depuis le réseau local ou par le VPN WireGuard.

## Préparer le Raspberry Pi 4 en serveur

Dokploy demande au minimum 2 Go de RAM et 30 Go de disque ([documentation Dokploy](https://docs.dokploy.com/docs/core/installation)) ; avec PostgreSQL, l'API et le site sur la même machine, un Pi 4 de 8 Go sur SSD est le bon choix.

| Élément | Choix | Pourquoi |
| --- | --- | --- |
| Modèle | Raspberry Pi 4, 8 Go (4 Go au minimum) | Marge pour PostgreSQL, Next.js, l'API et Dokploy |
| Stockage | SSD branché en USB 3, démarrage sur le SSD | Une carte microSD s'use vite avec une base de données |
| Système | Ubuntu Server 24.04 LTS 64 bits (ARM64) | Distribution testée par Dokploy ; Raspberry Pi OS Lite 64 bits possible aussi |
| Alimentation | Bloc officiel 5 V 3 A, onduleur conseillé | Une coupure brutale peut corrompre la base |
| Refroidissement | Boîtier avec dissipateur ou ventilateur | Évite le ralentissement du processeur en charge |
| Réseau | Câble Ethernet, IP locale fixe (réservation DHCP sur la box) | Stabilité, adresse connue pour l'administration |

**Mise en service, dans l'ordre :**

1. Installer Ubuntu Server 64 bits sur le SSD avec Raspberry Pi Imager, en activant SSH par clé.
2. Mettre à jour le système et activer les mises à jour de sécurité automatiques (`unattended-upgrades`).
3. Désactiver la connexion SSH par mot de passe et par `root` ; installer `fail2ban`.
4. Activer le pare-feu `ufw` : n'ouvrir que SSH depuis le réseau local et les ports 80 et 443.
5. Installer Dokploy avec son script officiel (`curl -sSL https://dokploy.com/install.sh | sh`) ; il installe Docker, Docker Swarm et Traefik.
6. Ne jamais exposer l'interface d'administration Dokploy (port 3000) sur Internet : y accéder depuis le réseau local ou par le VPN WireGuard.
7. Rendre le site joignable depuis Internet, au choix :
   - **Cloudflare Tunnel (recommandé)** : aucun port à ouvrir sur la box, adresse IP de la maison masquée, fonctionne même si l'IP change ;
   - **Ouverture des ports 80 et 443 sur la box** vers le Pi, avec un DNS dynamique si l'IP de la box change.

Le support d'ARM64 par Dokploy est à confirmer lors de l'installation : sa documentation ne liste pas les architectures, mais il s'appuie sur Docker, qui fonctionne sur ARM64.

## Déploiement

Les images Docker sont construites par GitHub Actions, pas sur le Raspberry Pi : compiler Next.js sur un Pi 4 est lent et peut saturer sa mémoire. Dokploy se contente de récupérer les images prêtes et de les lancer.

1. **Push sur la branche `main`** : GitHub Actions lance le lint, la vérification des types et les tests.
2. **Build** : si tout passe, GitHub Actions construit les images `web` et `api` pour l'architecture `linux/arm64` (Docker Buildx).
3. **Publication** : les images sont envoyées sur GitHub Container Registry (`ghcr.io`), étiquetées avec le numéro de commit.
4. **Déclenchement** : GitHub Actions appelle le webhook de déploiement Dokploy de chaque application.
5. **Déploiement** : Dokploy récupère la nouvelle image, applique les migrations Prisma (`prisma migrate deploy` au démarrage de l'API) et remplace l'ancien conteneur.
6. **Retour arrière** : en cas de problème, redéployer dans Dokploy l'image du commit précédent.

| Application | Type dans Dokploy | Domaine (exemple) |
| --- | --- | --- |
| `web` (Next.js) | Application, image Docker depuis GHCR | `loumybox.fr` |
| `api` (Fastify) | Application, image Docker depuis GHCR | `api.loumybox.fr` |
| PostgreSQL | Base de données Dokploy, avec sauvegardes planifiées | Non exposée sur Internet |
| Fichiers (PDF, photos, pièces d'identité) | Volume persistant de l'API, sur le SSD | Servis uniquement par l'API, après contrôle d'accès |

- Les secrets (`DATABASE_URL`, `JWT_SECRET`, clé de chiffrement, clés SMTP et paiement) sont saisis dans les variables d'environnement Dokploy, jamais dans le dépôt Git. Le fichier `.env.example` liste les variables sans leurs valeurs.
- L'application mobile ne passe pas par le Pi : elle est compilée par EAS Build, et ses correctifs JavaScript sont publiés par EAS Update. Elle appelle `api.loumybox.fr`.

## Environnement de développement et tests

Tout le développement et tous les tests tournent dans Docker : une seule commande, `docker compose up`, lance la base, l'API, le site et les services de test, sans rien installer d'autre que Docker. Seule l'application mobile Expo tourne en dehors, car elle doit communiquer avec ton téléphone.

| Service | Image | Adresse en local | Rôle |
| --- | --- | --- | --- |
| `db` | PostgreSQL (même version qu'en production) | `localhost:5432` | Base de données de développement |
| `api` | Dockerfile de l'API, cible `dev` | `localhost:4000` | API Fastify, rechargement automatique |
| `web` | Dockerfile du site, cible `dev` | `localhost:3000` | Site Next.js, rechargement automatique |
| `mailpit` | `axllent/mailpit` | `localhost:8025` | Reçoit tous les emails envoyés, sans rien envoyer pour de vrai |
| `minio` | `minio/minio` | `localhost:9001` | Stockage S3 local pour tester fichiers et sauvegardes |

```yaml
# docker-compose.yml — développement
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: loumybox
      POSTGRES_PASSWORD: loumybox
      POSTGRES_DB: loumybox
    ports: ["5432:5432"]
    volumes: [db-data:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "loumybox"]
      interval: 5s

  api:
    build: { context: ., dockerfile: apps/api/Dockerfile, target: dev }
    command: npm run dev -w apps/api
    env_file: .env
    environment:
      DATABASE_URL: postgresql://loumybox:loumybox@db:5432/loumybox
      SMTP_HOST: mailpit
      SMTP_PORT: 1025
      S3_ENDPOINT: http://minio:9000
    ports: ["4000:4000"]
    volumes: [".:/app", "/app/node_modules"]
    depends_on:
      db: { condition: service_healthy }

  web:
    build: { context: ., dockerfile: apps/web/Dockerfile, target: dev }
    command: npm run dev -w apps/web
    environment:
      NEXT_PUBLIC_API_URL: http://localhost:4000
      WATCHPACK_POLLING: "true"   # rechargement fiable sur Mac et Windows
    ports: ["3000:3000"]
    volumes: [".:/app", "/app/node_modules"]
    depends_on: [api]

  mailpit:
    image: axllent/mailpit
    ports: ["8025:8025", "1025:1025"]

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: loumybox
      MINIO_ROOT_PASSWORD: loumybox-dev
    ports: ["9000:9000", "9001:9001"]
    volumes: [minio-data:/data]

volumes:
  db-data:
  minio-data:
```

Chaque application a un seul Dockerfile en plusieurs étapes : la cible `dev` sert au développement (code monté depuis ta machine, rechargement automatique), la cible finale produit l'image ARM64 déployée par Dokploy. Les identifiants ci-dessus ne servent qu'en local.

| Action | Commande |
| --- | --- |
| Démarrer tout | `docker compose up` |
| Arrêter | `docker compose down` |
| Appliquer les migrations | `docker compose exec api npx prisma migrate dev` |
| Remplir la base avec les données d'exemple | `docker compose exec api npm run db:seed` |
| Lancer les tests | `docker compose run --rm api npm test` |
| Lancer les parcours dans un navigateur | `npm run e2e` depuis ta machine, la stack lancée |
| Repartir d'une base vide | `docker compose down -v` puis `docker compose up` |
| Après ajout d'une dépendance | `docker compose up --build` |
| Tester les images de production avant de pousser | `docker compose -f docker-compose.prod.yml up --build` |
| Application mobile (hors Docker) | `cd apps/mobile && npx expo start`, avec `EXPO_PUBLIC_API_URL` = l'adresse IP locale de ton ordinateur, port 4000 |

Dans GitHub Actions, les tests tournent avec le même `docker-compose.yml` : ce qui passe sur ta machine passe en CI, et inversement.

## Conventions de code

Le code se lit comme s'il avait été écrit par une seule personne : même organisation, mêmes noms, mêmes règles dans les trois applications.

**Organisation du monorepo**

```
apps/
├── web/      → Next.js (back-office et page publique)
├── mobile/   → Expo (propriétaire et locataire)
└── api/      → Fastify + Prisma
packages/
├── shared/   → schémas Zod, types, constantes (statuts, rôles)
└── config/   → réglages ESLint, Prettier, TypeScript, tokens de la charte
```

| Sujet | Règle |
| --- | --- |
| Langue | Code, noms et commits en anglais ; textes affichés en français, regroupés dans des fichiers de traduction |
| Nommage | `camelCase` pour variables et fonctions, `PascalCase` pour composants et types, `kebab-case` pour les fichiers |
| Modèle de données | Tables au singulier dans Prisma (`Company`, `Site`, `Unit`, `Lease`, `Tenant`, `Payment`) |
| Validation | Toute entrée de l'API est validée par un schéma Zod de `packages/shared`, réutilisé par les formulaires web et mobile |
| Droits | Chaque route de l'API vérifie le rôle de l'utilisateur dans la société concernée (propriétaire, gestionnaire, associé, locataire) |
| Argent | Montants stockés en centimes (entiers), jamais en nombres à virgule |
| Dates | Stockées en UTC, affichées au fuseau Europe/Paris |
| Style | ESLint et Prettier obligatoires, vérifiés par la CI |
| Tests | Vitest pour l'API et les schémas ; tests de bout en bout des parcours clés (Playwright, dossier `e2e`) à chaque pull request |
| Git | Une branche par fonctionnalité, pull request vers `main`, messages de commit au format Conventional Commits (`feat:`, `fix:`, `chore:`) |
| Versions | Dépendances à jour une fois par mois ; montée de version majeure seulement après test |

## Sécurité, sauvegardes et RGPD

Un serveur à la maison peut tomber en panne, brûler ou être volé : les sauvegardes partent donc chaque nuit hors du Raspberry Pi, et les données sensibles sont chiffrées.

**Sauvegardes**

| Quoi | Comment | Fréquence | Conservation |
| --- | --- | --- | --- |
| Base PostgreSQL | Sauvegarde planifiée Dokploy vers un stockage S3 externe | Chaque nuit | 7 jours, puis 4 semaines |
| Fichiers (PDF, photos, pièces) | Sauvegarde du volume vers le même stockage S3 | Chaque nuit | 7 jours, puis 4 semaines |
| Configuration Dokploy | Sauvegarde Dokploy intégrée | Chaque semaine | 4 semaines |
| Test de restauration | Restaurer la dernière sauvegarde dans une base de test | Chaque mois | — |

Le stockage S3 est choisi chez un hébergeur européen (par exemple Scaleway ou OVHcloud), pour garder les données dans l'Union européenne.

**Sécurité**

- HTTPS partout ; HTTP redirigé vers HTTPS par Traefik ou Cloudflare.
- Mots de passe et codes d'accès hachés (Argon2 ou bcrypt), jamais stockés en clair.
- RIB et pièces d'identité chiffrés (AES-256) ; la clé de chiffrement est une variable d'environnement, jamais dans la base ni dans Git.
- Fichiers jamais servis en accès direct : l'API vérifie les droits, puis envoie le fichier.
- Limitation du nombre de requêtes sur la connexion et l'inscription, contre les attaques par force brute.
- Interface Dokploy, base de données et SSH jamais exposés sur Internet ; accès à distance par le VPN WireGuard.
- Mises à jour de sécurité du système automatiques ; Dokploy et les images mises à jour chaque mois.

**RGPD**

- Loumybox traite des données personnelles (identité, coordonnées, RIB, pièces d'identité) : tenir un registre des traitements et publier une politique de confidentialité et des mentions légales.
- Lister les sous-traitants qui reçoivent des données : Cloudflare, service d'envoi d'emails, prestataire de paiement, Expo, stockage des sauvegardes.
- Fixer une durée de conservation par type de donnée, en particulier pour les pièces d'identité, et supprimer automatiquement ce qui est expiré.
- Permettre à un utilisateur de consulter, d'exporter et de supprimer ses données.
- Prévoir la marche à suivre en cas de fuite de données (notification à la CNIL sous 72 heures).

## Choix encore ouverts

Cinq choix restent à trancher ; les trois premiers bloquent la phase 2, les deux derniers la phase 3.

| Sujet | Options | Recommandation | À trancher avant |
| --- | --- | --- | --- |
| Accès depuis Internet | Cloudflare Tunnel ou ouverture des ports de la box | Cloudflare Tunnel : rien à ouvrir, IP masquée | Phase 2 |
| Envoi des emails | Brevo, Postmark, Scaleway TEM ou autre service SMTP | Un service externe : un email envoyé depuis une connexion de particulier finit souvent en spam | Phase 2 |
| Réception des emails par société | Service avec réception par webhook (Postmark, Brevo, etc.) | Le même service que pour l'envoi, si possible | Phase 2 |
| Paiement en ligne et prélèvement | Stripe ou GoCardless | Stripe (Stripe Connect) : moins cher par prélèvement pour des loyers de box, et carte bancaire incluse — voir le document Paiements. En bêta, paiements simulés | Phase 3 |
| Signature électronique des baux | Yousign, Docusign ou autre | Un service français conforme eIDAS (par exemple Yousign) | Phase 3 |

Les services de paiement et de signature appellent l'API par des webhooks : l'API doit donc rester joignable en HTTPS depuis Internet, ce que permettent les deux options d'accès.

**Décisions prises avec les maquettes (décembre 2026)**

| Sujet | Décision |
| --- | --- |
| Espace locataire web | Ajouté au site Next.js : suivi de la demande, signature, bail, paiements et documents, en version réduite par rapport à l'app. Développé en phase 3 avec la page publique et le tunnel web |
| SMS | Aucun prestataire SMS en V1. Rappels de visite par email et par notification dans l'app |
| Notifications dans l'app | Expo Notifications (service d'envoi d'Expo), déclenchées par l'API |
| Signature du bail | Simulée pendant la bêta (nom et code affichés, sans valeur juridique) ; bail réel signé sur papier ou en PDF et déposé dans l'app. En phase 3, prestataire de signature conforme eIDAS, qui envoie lui-même le code SMS |
| Paiements | Simulés pendant la bêta ; Stripe en phase 3 |
| Contrôle des pièces au dépôt | Mesure de netteté de la photo dans l'app avant envoi ; date d'expiration saisie ou lue sur la pièce, vérifiée par l'API |
| Taille des fichiers | 10 Mo au plus, photos compressées dans l'app avant envoi |

## Limites du Raspberry Pi et plan de migration

Le Raspberry Pi 4 convient à la bêta et aux premiers clients ; il faudra passer sur un serveur loué quand le service deviendra critique pour des clients payants.

| Limite | Conséquence | Parade |
| --- | --- | --- |
| Une seule machine, à la maison | Coupure de courant ou d'Internet = site et application hors ligne | Onduleur, surveillance avec alerte, sauvegardes hors site |
| Connexion Internet de particulier | Débit montant limité, IP qui peut changer | Cloudflare Tunnel, images et PDF compressés |
| Puissance limitée (4 cœurs ARM, 8 Go) | Lenteurs si le trafic augmente | Builds dans la CI, surveillance CPU et mémoire dans Dokploy |
| Matériel unique | Panne du SSD ou du Pi = restauration nécessaire | Procédure de restauration testée chaque mois |

**Quand migrer :** dès qu'une de ces conditions est remplie — publication sur les stores (phase 4), premiers propriétaires payants, ou plus d'une coupure par mois.

**Comment migrer :** tout tourne dans Docker sous Dokploy, la migration ne demande donc aucune réécriture. Il suffit d'installer Dokploy sur un serveur loué en France (ARM64 ou x86, les images sont construites pour les deux si besoin), de restaurer la dernière sauvegarde de la base et des fichiers, puis de faire pointer le domaine vers le nouveau serveur.
