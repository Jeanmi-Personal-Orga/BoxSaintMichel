# Architecture technique

## Vue d'ensemble

```
┌─────────────────────────────────────────────────────┐
│                   Client VPN                        │
│           (WireGuard / OpenVPN)                     │
└──────────────────────┬──────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────┐
│              Serveur interne (LAN)                   │
│                                                      │
│  ┌─────────────┐   ┌──────────┐   ┌─────────────┐   │
│  │  Nginx       │   │  App     │   │  PostgreSQL │   │
│  │  (reverse    │──▶│  Server  │◀──│  (DB)       │   │
│  │   proxy)     │   │          │   │             │   │
│  └─────────────┘   └────┬─────┘   └─────────────┘   │
│                         │                            │
│  ┌──────────────────────▼─────────────────────────┐  │
│  │  Services externes                              │  │
│  │  ┌─────────────┐  ┌───────────────────────┐    │  │
│  │  │ Google API   │  │ Microsoft Graph API   │    │  │
│  │  │ (Gmail)      │  │ (Outlook / Azure AD)  │    │  │
│  │  └─────────────┘  └───────────────────────┘    │  │
│  └─────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
```

## Stack détaillée

Stack choisie après [benchmarks](docs/benchmark.md) — voir le rapport complet.

| Couche           | Choix retenu              |
|------------------|---------------------------|
| **Backend**      | **Fastify** (Node.js)     |
| **Frontend**     | **Next.js** (React)       |
| **Base de données** | **PostgreSQL**         |
| **Mobile**       | **PWA** puis React Native si besoin |
| **ORM**          | **Prisma**                |
| **Auth**         | NextAuth.js               |
| **PDF**          | Puppeteer                 |
| **Styling**      | Tailwind CSS              |

### Frontend
- **Framework** : Next.js (App Router)
- **Styling** : Tailwind CSS
- **État** : React Query (TanStack Query)
- **PDF** : Puppeteer (génération côté serveur)
- **Auth** : NextAuth.js

### Backend
- **API** : Fastify (Node.js)
- **ORM** : Prisma
- **Validation** : Zod / TypeBox

### Base de données
- **SGBD** : PostgreSQL 16
- **Stockage fichiers** : Volume Docker persistant

### Infrastructure
- **Conteneurisation** : Docker + Docker Compose
- **Serveur web** : Nginx (reverse proxy)
- **VPN** : WireGuard
- **Certificats** : Auto-signé (réseau interne)

## Modèle de données

```
Sites ──┬── Folders ── Leases ── Tenants
        │       │
        │       └── Emails
        │
        └── Users (accès)
```

### Table `users`
| Champ          | Type      | Description                          |
|----------------|-----------|--------------------------------------|
| id             | UUID      | Clé primaire                         |
| email          | VARCHAR   | Email de connexion                   |
| password       | VARCHAR   | Mot de passe hashé (admin)           |
| name           | VARCHAR   | Nom d'affichage                      |
| microsoft_id   | VARCHAR   | ID unique Microsoft                  |
| role           | ENUM      | 'admin', 'manager', 'viewer'         |
| created_at     | TIMESTAMP | Date de création                     |
| updated_at     | TIMESTAMP | Date de mise à jour                  |

### Table `sites`
| Champ       | Type      | Description                          |
|-------------|-----------|--------------------------------------|
| id          | UUID      | Clé primaire                         |
| name        | VARCHAR   | Nom du site (ex: "Résidence X Paris")|
| address     | TEXT      | Adresse complète                     |
| photo       | VARCHAR   | URL de la photo / icône              |
| created_at  | TIMESTAMP | Date de création                     |

### Table `folders`
| Champ          | Type      | Description                          |
|----------------|-----------|--------------------------------------|
| id             | UUID      | Clé primaire                         |
| name           | VARCHAR   | Nom du dossier (ex: "Box A12")       |
| site_id        | UUID      | FK → sites.id                        |
| photo          | VARCHAR   | URL de la photo / icône              |
| access_code    | VARCHAR   | Code d'accès hashé (nullable)        |
| status         | ENUM      | 'libre', 'occupé', 'en_attente'      |
| created_at     | TIMESTAMP | Date de création                     |
| updated_at     | TIMESTAMP | Date de mise à jour                  |

### Table `tenants`
| Champ          | Type      | Description                          |
|----------------|-----------|--------------------------------------|
| id             | UUID      | Clé primaire                         |
| first_name     | VARCHAR   | Prénom                               |
| last_name      | VARCHAR   | Nom                                  |
| phone          | VARCHAR   | Téléphone                            |
| email          | VARCHAR   | Email                                |
| rib_encrypted  | TEXT      | RIB chiffré (AES-256-GCM)            |
| rib_iv         | VARCHAR   | IV pour le déchiffrement             |
| created_at     | TIMESTAMP | Date de création                     |
| updated_at     | TIMESTAMP | Date de mise à jour                  |

### Table `leases`
| Champ             | Type      | Description                          |
|-------------------|-----------|--------------------------------------|
| id                | UUID      | Clé primaire                         |
| folder_id         | UUID      | FK → folders.id                      |
| tenant_id         | UUID      | FK → tenants.id                      |
| start_date        | DATE      | Date d'entrée du locataire           |
| end_date          | DATE      | Date de fin du bail (nullable)       |
| rent_amount       | DECIMAL   | Montant du loyer mensuel             |
| deposit_amount    | DECIMAL   | Montant du dépôt de garantie         |
| lease_pdf         | VARCHAR   | URL du PDF du bail                   |
| created_at        | TIMESTAMP | Date de création                     |
| updated_at        | TIMESTAMP | Date de mise à jour                  |

### Table `emails`
| Champ       | Type      | Description                          |
|-------------|-----------|--------------------------------------|
| id          | UUID      | Clé primaire                         |
| folder_id   | UUID      | FK → folders.id (nullable)           |
| from_email  | VARCHAR   | Expéditeur                           |
| subject     | VARCHAR   | Objet de l'email                     |
| body_preview| TEXT      | Aperçu du corps                      |
| received_at | TIMESTAMP | Date de réception                    |
| source      | ENUM      | 'gmail', 'outlook'                   |
| read        | BOOLEAN   | Lu / non lu                          |

## Flux d'authentification (Microsoft)

1. L'utilisateur clique sur "Connexion avec Microsoft"
2. Redirection vers `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize`
3. L'utilisateur autorise les scopes demandés
4. Microsoft redirige vers notre callback avec un code d'autorisation
5. Le serveur échange le code contre un token d'accès et un refresh token
6. Le token est stocké en session (JWT côté serveur ou HttpOnly cookie)
7. L'utilisateur est connecté
