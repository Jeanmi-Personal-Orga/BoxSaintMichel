# Guide d'installation

## Prérequis

- Docker et Docker Compose (version 2+)
- Git
- Clé API Google (Gmail API)
- Application Microsoft inscrite dans Azure AD
- VPN configuré (WireGuard ou OpenVPN)

## Installation

### 1. Cloner le dépôt

```bash
git clone git@github.com:Jeanmi-Personal-Orga/BoxSaintMichel.git
cd BoxSaintMichel
```

### 2. Configuration de l'environnement

Copier le fichier d'exemple :

```bash
cp .env.example .env
```

Variables à configurer :

```env
# Base de données
DATABASE_URL=postgresql://user:password@db:5432/boxsaintmichel

# Microsoft Azure AD
AZURE_AD_CLIENT_ID=your-client-id
AZURE_AD_CLIENT_SECRET=your-client-secret
AZURE_AD_TENANT_ID=your-tenant-id

# Google API (Gmail)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Session
SESSION_SECRET=votre-secret-tres-long

# Application
APP_URL=https://boxsaintmichel.local
```

### 3. Lancer l'application

```bash
docker compose up -d --build
```

### 4. Appliquer les migrations

```bash
docker compose exec app npm run db:migrate
```

### 5. Seed : créer le compte administrateur

```bash
docker compose exec app npm run db:seed
```

Compte créé par défaut :

| Email             | Mot de passe |
|-------------------|-------------|
| admin@admin.fr    | admin1234   |

> Modifiable via les variables d'environnement `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `.env`.

### 6. Accéder à l'application

Ouvrir `https://boxsaintmichel.local:8443` (après configuration VPN)

## Connexion VPN

L'application n'est accessible que via le réseau interne. Un accès VPN est requis.

### Configuration WireGuard (exemple)

```ini
[Interface]
PrivateKey = client-privkey
Address = 10.0.0.2/24
DNS = 10.0.0.1

[Peer]
PublicKey = server-pubkey
Endpoint = vpn.domaine.com:51820
AllowedIPs = 10.0.0.0/24
PersistentKeepalive = 25
```

## Développement local

```bash
# Démarrer les services
docker compose up -d

# Voir les logs
docker compose logs -f app

# Executer des commandes dans le conteneur
docker compose exec app bash
```
