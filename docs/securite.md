# Sécurité

## Chiffrement du RIB

Le RIB des locataires est une donnée sensible. Il est chiffré en base de données selon le procédé suivant :

### Fonctionnement
- Le RIB est chiffré avec **AES-256-GCM** côté serveur avant insertion en base
- La clé de chiffrement est dérivée du mot de passe de l'utilisateur via **Argon2id**
- Chaque RIB possède un IV (vecteur d'initialisation) unique stocké à côté des données chiffrées
- Le déchiffrement n'est possible que si l'utilisateur est connecté (la clé est en mémoire session)

### Schéma
```
RIB en clair
    │
    ▼
Génération d'un IV aléatoire (12 octets)
    │
    ▼
Chiffrement AES-256-GCM avec clé dérivée du mot de passe
    │
    ▼
Stockage en base : { iv: "<hex>", ciphertext: "<hex>", tag: "<hex>" }
```

### Limitations
- La clé de déchiffrement n'est jamais stockée en base de données
- Si l'utilisateur change son mot de passe, les RIB doivent être rechiffrés
- Si l'utilisateur perd son mot de passe, les RIB sont irrécupérables

## Hachage des codes d'accès

Les codes d'accès aux dossiers sont hachés avec **bcrypt** :

- Coût (cost factor) : 12 minimum
- Sel aléatoire généré automatiquement par bcrypt
- Comparaison via `bcrypt.compare()` lors de la vérification

## Sécurisation des tokens API

- Tokens JWT signés avec HS256 ou RS256
- Expiration courte (15 minutes pour l'access token, 7 jours pour le refresh token)
- Stockage des tokens dans des HttpOnly cookies (protégés contre XSS)
- CSRF protection via SameSite=Strict et tokens anti-CSRF

## Sécurisation du transport

- Chiffrement TLS 1.3 obligatoire (certificat Let's Encrypt ou CA interne)
- HSTS activé
- L'application n'est accessible que via le réseau interne ou VPN

## Rate limiting

- Limitation du nombre de requêtes par IP (100 req/min)
- Limitation stricte sur les tentatives de code d'accès (5 tentatives, puis blocage 15 minutes)
- Limitation sur l'authentification (10 tentatives, puis blocage 30 minutes)

## Base de données

- Connexion PostgreSQL chiffrée (TLS)
- Mots de passe forts générés automatiquement
- Utilisation de migrations versionnées (Prisma Migrate ou Laravel Migrations)
- Requêtes paramétrées (protection contre les injections SQL)

## Upload de fichiers

- Validation stricte des types MIME (uniquement PDF, JPEG, PNG, WebP)
- Limite de taille : 10 Mo par fichier
- Scan antivirus optionnel (ClamAV)
- Stockage hors du webroot (volume Docker dédié)
- Noms de fichiers randomisés (UUID) pour éviter les collisions et les traversées de répertoire
