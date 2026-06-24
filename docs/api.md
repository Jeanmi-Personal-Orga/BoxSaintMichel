# API REST

## Authentification

Toutes les routes (sauf login) nécessitent un token JWT dans l'en-tête :

```
Authorization: Bearer <token>
```

## Endpoints

### Auth

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/auth/microsoft`        | Redirige vers Microsoft OAuth    |
| GET     | `/api/auth/microsoft/callback` | Callback OAuth Microsoft      |
| POST    | `/api/auth/logout`           | Déconnexion                      |
| GET     | `/api/auth/me`               | Informations de l'utilisateur    |

### Sites

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/sites`                 | Liste des sites                  |
| POST    | `/api/sites`                 | Créer un site                    |
| GET     | `/api/sites/:id`             | Détail d'un site                 |
| PUT     | `/api/sites/:id`             | Modifier un site                 |
| DELETE  | `/api/sites/:id`             | Supprimer un site                |

### Dossiers

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/folders`               | Liste des dossiers               |
| POST    | `/api/folders`               | Créer un dossier                 |
| GET     | `/api/folders/:id`           | Détail d'un dossier              |
| PUT     | `/api/folders/:id`           | Modifier un dossier              |
| DELETE  | `/api/folders/:id`           | Supprimer un dossier             |
| POST    | `/api/folders/:id/verify-code` | Vérifier le code d'accès       |
| PUT     | `/api/folders/:id/code`      | Définir/modifier le code d'accès |

### Locataires

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/tenants`               | Liste des locataires             |
| POST    | `/api/tenants`               | Créer une fiche locataire        |
| GET     | `/api/tenants/:id`           | Détail d'un locataire            |
| PUT     | `/api/tenants/:id`           | Modifier un locataire            |
| DELETE  | `/api/tenants/:id`           | Supprimer un locataire           |

### Baux (Leases)

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/leases`                | Liste des baux                   |
| POST    | `/api/leases`                | Créer un bail                    |
| GET     | `/api/leases/:id`            | Détail d'un bail                 |
| PUT     | `/api/leases/:id`            | Modifier un bail                 |
| DELETE  | `/api/leases/:id`            | Supprimer un bail                |
| GET     | `/api/leases/export/:id`     | Exporter un bail en PDF          |
| GET     | `/api/leases/rented`         | Liste des locations en cours (pour `/louer`) |

### Emails

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| GET     | `/api/emails`                | Liste des emails synchronisés    |
| POST    | `/api/emails/sync`           | Déclencher une synchronisation   |
| PUT     | `/api/emails/:id/link`       | Lier un email à un dossier       |
| PUT     | `/api/emails/:id/read`       | Marquer comme lu                 |

### Photos

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| POST    | `/api/upload/photo`          | Uploader une photo               |
| GET     | `/api/files/:filename`       | Récupérer un fichier             |

### PDF

| Méthode | Route                        | Description                     |
|---------|------------------------------|----------------------------------|
| POST    | `/api/upload/pdf`            | Importer un PDF                  |
| POST    | `/api/leases/:id/export`     | Générer et exporter un PDF       |

## Pagination

Les listes supportent la pagination via les paramètres `page` et `limit` :

```
GET /api/folders?page=1&limit=20
```

Réponse :

```json
{
  "data": [...],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

## Filtres

Les endpoints de liste acceptent des filtres :

```
GET /api/leases?status=occupied&site_id=uuid&start_date_gte=2025-01-01
```
