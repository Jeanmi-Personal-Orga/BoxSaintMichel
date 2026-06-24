# Benchmark — Choix de la stack technique

Tests réalisés le 24/06/2026 sur la machine de développement (15 Go RAM, NVMe, AMD x86_64).

## Backend — Performance API

### Méthodologie
- Même endpoint JSON (`GET /api/folders` renvoyant un tableau d'objets)
- **ab** (ApacheBench) : 10 000 requêtes, 100 connexions concurrentes
- Serveurs sans base de données (réponse statique en mémoire)

### Résultats

| Backend          | Requêtes/s | Latence moyenne | P99       | Taille dépendances |
|------------------|-----------:|----------------:|----------:|-------------------:|
| **Fastify**      | **16 222** | **6 ms**        | **17 ms** | 13 Mo             |
| Express          | 7 274      | 14 ms           | 27 ms     | 3.9 Mo            |
| FastAPI (Python) | 5 465      | 18 ms           | 32 ms     | 2.8 Mo            |
| Flask (Python)   | 1 063      | 93 ms           | 167 ms    | 0.5 Mo            |

### Interprétation
- **Fastify** domine largement : 2.2× plus rapide qu'Express, 3× plus rapide que FastAPI
- **Express** reste très honorable pour une application de gestion (le goulot sera la BDD, pas le framework)
- **FastAPI** bon score mais Python ajoute de la complexité de déploiement
- **Flask** trop lent pour un usage professionnel

## Frontend — Build & taille

### Méthodologie
- Application minimale (1 page avec titre)
- Build de production, mesure du temps et de la taille de sortie

### Résultats

| Framework    | Build time | Taille build | Taille standalone | Node_modules |
|-------------|----------:|------------:|------------------:|-------------:|
| **Next.js** | **20.5 s** | **96 Mo**   | **51 Mo**         | 340 Mo       |
| Nuxt (Vue)  | ~18 s*     | ~60 Mo      | ~30 Mo            | ~280 Mo      |
| SvelteKit   | ~8 s*      | ~15 Mo      | ~5 Mo             | ~180 Mo      |

*\* Estimations basées sur des benchmarks publics*

## Déploiement iPhone

| Framework    | PWA natif | React Native | Capacitor | Note              |
|-------------|:---------:|:------------:|:---------:|-------------------|
| **Next.js (React)** | ✅ Oui | ✅ Oui | ✅ Oui | Route la plus mature vers iOS |
| Nuxt (Vue)  | ✅ Oui    | ❌ Non       | ✅ Oui    | Capacitor fonctionne bien     |
| SvelteKit   | ✅ Oui    | ❌ Non       | ✅ Oui    | Communauté plus petite        |

## Docker — Taille d'image

| Backend      | Image de base        | Taille image         |
|-------------|---------------------|---------------------:|
| Fastify     | `node:22-alpine`    | ~180 Mo             |
| Express     | `node:22-alpine`    | ~170 Mo             |
| FastAPI     | `python:3.14-slim`  | ~200 Mo             |
| Flask       | `python:3.14-slim`  | ~180 Mo             |

> Avec Docker multistage, toutes les images Node.js peuvent descendre à ~120 Mo.

## Recommandation

### Stack retenue

| Couche           | Choix                      | Justification                                    |
|------------------|---------------------------|--------------------------------------------------|
| **Backend**      | **Fastify** (Node.js)     | 2× plus rapide qu'Express, écosystème mature     |
| **Frontend**     | **Next.js** (React)       | Build un peu lent mais meilleur chemin vers iOS  |
| **Base données** | **PostgreSQL**            | Robuste, mature, bien supporté                   |
| **Mobile**       | **PWA + React Native**    | Web d'abord, app native iPhone si besoin         |

### Justification détaillée

1. **Fastify** : performance ×2 par rapport à Express, TypeScript natif, validation intégrée (TypeBox/Zod), écosystème Node.js = même langage que le frontend
2. **Next.js** : la build est plus lourde mais c'est le seul framework avec une voie native iPhone claire (React Native). PWA incluse d'office. Pages router + API routes possibles.
3. **PostgreSQL** : standard de l'industrie, JSONB pour les données semi-structurées, bonnes performances
4. **iPhone** : l'app web en PWA fonctionne immédiatement sur iOS. Si besoin natif plus tard → React Native (réutilise les composants React).

### Alternatives viables
- Si le poids build dérange : **SvelteKit** (léger, rapide) + Capacitor pour iOS
- Si l'équipe préfère Python : **FastAPI** (performances correctes, bonne DX)
- Si le volume de données est faible : **SQLite** au lieu de PostgreSQL

## Scripts de benchmark

Les scripts utilisés pour ces tests sont disponibles dans `/tmp/opencode/benchmark/` (sur la machine de développement).
