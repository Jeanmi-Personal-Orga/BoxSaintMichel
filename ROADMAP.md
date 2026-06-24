# Roadmap — BoxSaintMichel

## Phase 1 — Fondations

- [x] Documentation fonctionnelle et technique
- [x] Benchmark et choix de la stack (Fastify + Next.js + PostgreSQL)
- [x] CI/CD GitHub Actions (lint → test → build → deploy)
- [x] Dockerfile + docker-compose.yml
- [x] Structure monorepo (apps/web + apps/api)
- [ ] Mise en place de Prisma (schéma, migrations, seed)
- [ ] Authentification Microsoft OAuth (NextAuth.js)
- [ ] Authentification Google OAuth (messagerie)
- [ ] Compte admin seed (admin@admin.fr / admin1234)
- [ ] Page de connexion
- [ ] Layout de base (sidebar, navigation)

## Phase 2 — Gestion des sites et dossiers

- [ ] CRUD Sites (créer, lister, modifier, supprimer un site)
- [ ] CRUD Dossiers (créer, lister, modifier, supprimer un dossier)
- [ ] Upload de photos / icônes pour sites et dossiers
- [ ] Page d'accueil avec liste des sites
- [ ] Navigation hiérarchique : Sites > Dossiers
- [ ] Code d'accès par dossier (hash bcrypt, vérification)

## Phase 3 — Locations et locataires

- [ ] CRUD Locataires
- [ ] CRUD Baux (leases)
- [ ] Page `/louer` — tableau des locations en cours
- [ ] Filtres et tris sur la page `/louer`
- [ ] Chiffrement du RIB (AES-256-GCM)
- [ ] Fiche locataire détaillée
- [ ] Historique des locations par locataire

## Phase 4 — PDF

- [ ] Import de PDF (upload + association à un dossier)
- [ ] Export PDF d'un bail
- [ ] Export PDF fiche locataire
- [ ] Export PDF page `/louer`

## Phase 5 — Messagerie

- [ ] Synchronisation Gmail API
- [ ] Synchronisation Microsoft Graph API
- [ ] Visualisation des emails dans l'interface
- [ ] Lien automatique email → dossier
- [ ] Notification nouveaux emails

## Phase 6 — iPhone & mobile

- [ ] PWA (manifest, service worker, offline)
- [ ] Responsive design
- [ ] Tests sur iOS Safari
- [ ] (Optionnel) Application React Native

## Phase 7 — Production

- [ ] Durcissement sécurité (rate limiting, headers)
- [ ] Sauvegarde automatique base de données
- [ ] Monitoring et logs
- [ ] Documentation déploiement
- [ ] Tests utilisateurs
