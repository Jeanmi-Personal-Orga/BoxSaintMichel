# W22 — Deux domaines : loumybox.fr et app.loumybox.fr

Branche `feat/w22-domaines`. Ticket #117. Cadrage « Site vitrine, recherche de box et photos » du 15 décembre 2026, § 2 (`docs/architecture.md`, où la tâche s'appelle W7).

## Ce qui a été fait

| Critère | Fait |
| --- | --- |
| Une seule application sert les deux domaines, aiguillés selon l'hôte | Le middleware range chaque page sur son domaine (`lib/domains.ts`). Il est activé par `PUBLIC_ORIGIN` et `APP_ORIGIN` ; sans elles, un seul domaine comme avant |
| Sur `loumybox.fr`, pas d'espace de gestion ; sur `app.`, l'accueil mène à la connexion | `/gestion/…` et `/invitations/…` demandés sur `loumybox.fr` sont **redirigés** vers `app.loumybox.fr`, avec le chemin et les paramètres (voir les écarts). L'accueil de `app.` mène à la connexion, ou à l'espace si on est connecté |
| `app.` envoie `X-Robots-Tag: noindex, nofollow` et un `robots.txt` `Disallow: /` | Posés par le middleware sur toutes les réponses de `app.`, relais de l'API compris. `sitemap.xml` y répond 404 |
| `loumybox.fr` a un `robots.txt` et un `sitemap.xml` limités aux pages publiques | `app/robots.ts` écarte les pages de compte. `app/sitemap.ts` liste l'accueil et les sites publiés, lus par une nouvelle route `GET /public/sites`. Les pages par ville s'y ajouteront avec W26 |
| La connexion actuelle est gardée, sans NextAuth | Mêmes cookies httpOnly. Avec `SESSION_COOKIE_DOMAIN=loumybox.fr`, ils valent pour les deux domaines |
| Doc de la mise en place à faire à la main | `docs/exemples/domaines/README.md` : Dokploy, Cloudflare Access sur `app.` seulement, Cloudflare Tunnel avant la bêta, vérifications |

### Détails

- **Pages des deux domaines** :
  - connexion, création de compte, mot de passe, changement d'email et relais `/api/…` ;
  - `/gestion` seul : il aiguille selon le rôle. Un locataire connecté sur `loumybox.fr` repart vers `/espace` sans passer par `app.`, que Cloudflare Access lui fermerait.
- **Espace locataire** : il reste sur `loumybox.fr`, avec l'invitation d'un locataire. Demandé sur `app.`, il est renvoyé vers `loumybox.fr`.
- **Liens des emails** :
  - l'API a une adresse de plus, `APP_URL`, pour les liens vers l'espace de gestion (nouvelle demande, visite, invitation d'un associé, fin de bail…) ;
  - les autres liens restent sur `WEB_URL` ;
  - sans `APP_URL`, les deux adresses sont la même.
- **Accueil provisoire de `loumybox.fr`** : titre « Trouver un box près de chez vous », liste des sites publiés, liens vers l'espace locataire et l'espace propriétaire. La recherche des maquettes V/01 à V/04 arrive avec W25. Sur un seul domaine, `/` mène toujours à la connexion.
- **Redirections derrière Traefik** : elles partent de l'adresse configurée du domaine demandé, pas de `request.url`, qui porte l'adresse interne du serveur. Défaut trouvé à l'essai, corrigé.
- **Essai en local** :
  - `NEXT_DIST_DIR` permet un second serveur de développement à côté du premier ;
  - mode d'emploi dans la doc, avec `loumybox.localhost` et `app.loumybox.localhost`.

### Écarts avec le ticket et le cadrage

- **Redirection plutôt que 404** pour une page de gestion demandée sur `loumybox.fr` : les liens des emails déjà envoyés et les favoris continuent de marcher, et `app.` reste derrière Access.
- **Pas de préfixe `/owner`** comme dans l'exemple du cadrage : les adresses actuelles (`/gestion/…`) sont gardées, le middleware les range par préfixe.
- **En-tête `X-Robots-Tag` posé par le site**, pas par un middleware Traefik : il marche quel que soit l'hébergement, sans réglage dans Dokploy.

## Captures

Serveur de développement lancé avec `loumybox.localhost:3100` et `app.loumybox.localhost:3100`, données de la démo. La liste de l'accueil montre aussi les sites laissés par les tests de bout en bout dans la base de développement.

| | |
| --- | --- |
| ![Accueil](W22/1-accueil.png) | ![Accueil 360 px](W22/2-accueil-360.png) |
| Accueil provisoire de `loumybox.fr` | Le même à 360 px |
| ![Propriétaire](W22/3-proprietaire-sur-app.png) | ![Locataire](W22/4-locataire-reste-public.png) |
| Claire Martin se connecte sur `loumybox.fr` et arrive connectée sur `app.loumybox.fr/gestion/…` : cookies posés pour `.loumybox.localhost` | Sophie Bernard, locataire, se connecte sur `loumybox.fr` et reste sur `loumybox.fr/espace` |
| ![app.](W22/5-app-connexion.png) | |
| `app.loumybox.fr/` sans session : la connexion, avec `X-Robots-Tag: noindex, nofollow` | |

## Vérifications

- **Tests unitaires** : 8 nouveaux dans `lib/domains.test.ts`. Ils couvrent :
  - le rangement de chaque page ;
  - les redirections dans les deux sens, avec chemin et paramètres ;
  - `noindex` sur `app.` et le `robots.txt` de `app.` ;
  - `www.` et le mode à un seul domaine.
- **Tests en base** : 257, dont 1 nouveau dans `public.db.test.ts` : `GET /public/sites` liste les sites publiés, sans session, jamais un site non publié, et seulement leur adresse, nom et date.
- **Essai dans le navigateur** (Playwright, deux domaines) :
  - propriétaire connecté depuis le site public et arrivé connecté sur `app.` ;
  - fiche publique demandée sur `app.` et renvoyée vers le site public ;
  - locataire resté sur le site public ;
  - `app.` sans session : connexion et `noindex`.
- **Réponses réelles** de chaque page sur chaque domaine : `docs/exemples/domaines/5-aiguillage.txt`.
- **Lint, types, Prettier, autres tests** : propres. Les tests de bout en bout tournent sur un seul domaine : rien n'y change.

## Points ouverts

- **Mise en place sur le serveur** (à faire à la main, voir la doc) : domaines et variables dans Dokploy, Cloudflare Access sur `app.loumybox.fr`, puis Cloudflare Tunnel avant l'ouverture de la bêta.
- **Navigation vers l'autre domaine** : quand une page du site public mène à `/gestion/…` (après la connexion d'un propriétaire), Next tente d'abord un chargement en arrière-plan, que le navigateur refuse entre deux domaines, puis recharge la page. Une erreur apparaît dans la console, mais le visiteur ne voit rien.
- **Pages par ville** dans le plan du site : avec W26.

## Exemples

`docs/exemples/domaines` :

- la liste des sites publiés ;
- les deux `robots.txt` ;
- le plan du site ;
- les réponses de chaque page sur chaque domaine.
