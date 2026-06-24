# MyLocation

Application web de gestion locative — visualisation des baux, gestion des locataires, import/export PDF, synchronisation email, et contrôle d'accès par dossier.

## Fonctionnalités

- Multi-sites : gestion de plusieurs résidences / propriétés depuis une seule interface
- Visualisation des baux locatifs (box / appartements)
- Connexion VPN au réseau distant + serveur interne
- Sélection d'un site et d'un lieu dans l'application
- Authentification Microsoft (OAuth)
- Import et export de PDFs
- Visualisation de la boîte mail en temps réel (Google API / Microsoft API)
- Importation de photos
- Création de dossiers avec nom, site, lieu, photo ou icône
- Code d'accès par dossier (hashé en base de données)
- Page `/louer` : liste des locations avec date d'entrée, date de fin, montant du loyer, dépôt de garantie
- Fiches locataires : téléphone, email, RIB (chiffré en base de données)
- Compte admin par défaut : `admin@admin.fr` / `admin1234`

## Stack technique (issue des benchmarks)

Voir le [rapport de benchmark complet](docs/benchmark.md).

| Couche       | Choix retenu               |
|-------------|-----------------------------|
| Frontend    | Next.js (React)             |
| Backend     | Fastify (Node.js)           |
| Base données| PostgreSQL                  |
| Auth        | Microsoft OAuth + Google    |
| VPN         | WireGuard                   |
| Conteneurs  | Docker + Docker Compose     |
| Email       | Gmail API + Microsoft Graph |
| PDF         | Puppeteer                   |
| Mobile      | PWA + React Native (futur)  |

## Documentation

- [Spécifications fonctionnelles](docs/specifications-fonctionnelles.md)
- [Architecture technique](docs/architecture.md)
- [Benchmark](docs/benchmark.md)
- [Guide d'installation](docs/installation.md)
- [API](docs/api.md)
- [Sécurité](docs/securite.md)
- [CI/CD](.github/workflows/ci.yml)

## Licence

Apache 2.0 — © 2026 Valentin (jeanmiii)
