# Deux domaines : loumybox.fr et app.loumybox.fr (W22)

Une seule application `apps/web` sert les deux domaines. Le middleware (`apps/web/src/middleware.ts`) range chaque page sur le sien, d'après `apps/web/src/lib/domains.ts`.

## Quelle page sur quel domaine

| Domaine | Pages | Indexation |
| --- | --- | --- |
| `loumybox.fr` | Accueil, fiches des sites (`/sites/…`), demandes, pages par ville (`/location-box/…`, W26), espace locataire (`/espace`), invitation d'un locataire | Indexé ; `robots.txt` écarte les pages de compte |
| `app.loumybox.fr` | Espace de gestion (`/gestion/…`), invitations des associés (`/invitations/…`) | Jamais : `X-Robots-Tag: noindex, nofollow` sur toutes les réponses, `robots.txt` = `Disallow: /`, pas de `sitemap.xml` |
| Les deux | Connexion, création de compte, mot de passe, changement d'email, `/gestion` seul (il aiguille selon le rôle), relais `/api/…` | Selon le domaine |

- Une page demandée sur le mauvais domaine **est redirigée** vers le bon, avec son chemin et ses paramètres. Le ticket parlait d'une erreur 404 ; la redirection garde les liens des anciens emails et les favoris.
- `www.loumybox.fr` renvoie vers `loumybox.fr`.
- L'espace locataire reste sur `loumybox.fr` : Cloudflare Access, devant `app.loumybox.fr`, bloquerait les locataires.
- **Session partagée** : avec `SESSION_COOKIE_DOMAIN=loumybox.fr`, les cookies de session valent pour les deux domaines. Un propriétaire qui se connecte sur `loumybox.fr` arrive connecté dans `app.loumybox.fr`. La connexion reste celle du site (cookies httpOnly), sans NextAuth.

## Variables d'environnement

| Variable | Service | Production | Sans elle |
| --- | --- | --- | --- |
| `PUBLIC_ORIGIN` | web | `https://loumybox.fr` | Un seul domaine, comme avant W22 |
| `APP_ORIGIN` | web | `https://app.loumybox.fr` | Un seul domaine, comme avant W22 |
| `SESSION_COOKIE_DOMAIN` | web | `loumybox.fr` | Une session par domaine : un propriétaire se reconnecte sur `app.` |
| `WEB_URL` | api | `https://loumybox.fr` | `http://localhost:3000` |
| `APP_URL` | api | `https://app.loumybox.fr` | `WEB_URL` : les liens des emails vers l'espace de gestion (demande reçue, visite, invitation d'associé) y mènent |

Sans `PUBLIC_ORIGIN` et `APP_ORIGIN`, rien ne change : développement, tests de bout en bout et CI tournent sur `localhost:3000`, et `/` mène à la connexion.

## Mise en place sur le serveur (à faire à la main)

1. **Dokploy** :
   - rattacher `loumybox.fr`, `www.loumybox.fr` et `app.loumybox.fr` à l'application web ;
   - `api.loumybox.fr` à l'API ;
   - renseigner les variables ci-dessus, puis redéployer.
2. **Cloudflare Access** sur `app.loumybox.fr` uniquement :
   - Zero Trust › Access › Applications › « Self-hosted », domaine `app.loumybox.fr` ;
   - règle « Allow », liste des emails autorisés : toi, SCI Loumie et les bêta-testeurs propriétaires ;
   - offre gratuite jusqu'à 50 utilisateurs ;
   - **jamais devant `api.loumybox.fr`** (l'application mobile ne pourrait plus l'appeler) **ni devant `loumybox.fr`** (visiteurs et locataires).
3. **Cloudflare Tunnel avant l'ouverture de la bêta** : Access ne filtre que le trafic qui passe par Cloudflare.
   - `cloudflared` sur le Raspberry Pi, avec une route par domaine vers Traefik ;
   - fermer ensuite les ports 80 et 443 de la box ;
   - en attendant, limiter le port 443 aux adresses de Cloudflare.
4. **Vérifier** :
   - `curl -sI https://app.loumybox.fr/connexion | grep -i x-robots-tag` → `noindex, nofollow` (derrière Access : depuis un poste autorisé) ;
   - `curl -s https://loumybox.fr/robots.txt` → fichier `2-robots-public.txt` ;
   - `https://loumybox.fr/gestion/…` → redirection vers `https://app.loumybox.fr/gestion/…`.

## Essayer les deux domaines en local

Les navigateurs envoient `*.localhost` sur la machine. Il faut un second serveur de développement, avec son propre dossier de construction :

```sh
cd apps/web
PUBLIC_ORIGIN=http://loumybox.localhost:3100 \
APP_ORIGIN=http://app.loumybox.localhost:3100 \
SESSION_COOKIE_DOMAIN=loumybox.localhost \
API_INTERNAL_URL=http://localhost:4000 NEXT_PUBLIC_API_URL=http://localhost:4000 \
NEXT_DIST_DIR=.next-domaines npx next dev --port 3100
```

Ouvrir ensuite http://loumybox.localhost:3100 (site public) et http://app.loumybox.localhost:3100 (espace de gestion).

Next ajoute alors `.next-domaines/types` à `apps/web/tsconfig.json` : ne pas garder ce changement (`git checkout apps/web/tsconfig.json`).

## Fichiers

| Fichier | Contenu |
| --- | --- |
| `1-sites-publies.json` | `GET /public/sites` sur la démo (sans les sites laissés par les tests de bout en bout) : accueil et plan du site |
| `2-robots-public.txt` | `robots.txt` de `loumybox.fr`, produit par `app/robots.ts` |
| `3-robots-app.txt` | `robots.txt` de `app.loumybox.fr`, servi par le middleware |
| `4-sitemap.xml` | Plan du site avec `PUBLIC_ORIGIN=https://loumybox.fr` et les deux sites de la démo. Même format que la sortie réelle, adresse remplacée |
| `5-aiguillage.txt` | Réponses réelles du serveur pour chaque page, sur chaque domaine |
