/**
 * Deux domaines, une seule application (cadrage § 2) :
 * - `loumybox.fr` : site public (accueil, fiches des sites, demandes), et l'espace locataire ;
 * - `app.loumybox.fr` : espace de gestion des propriétaires, derrière Cloudflare Access pendant
 *   la bêta, jamais indexé.
 *
 * Les adresses viennent de `PUBLIC_ORIGIN` et `APP_ORIGIN`. Sans elles (développement, tests de
 * bout en bout), le site garde un seul domaine et rien ne change.
 */

export type Origins = { public: string; app: string };

/** Pages réservées à un domaine ; les autres (connexion, mot de passe, relais de l'API…) vont sur les deux. */
type Area = 'public' | 'app' | 'both';

const APP_ONLY = ['/gestion/', '/invitations/'];
const PUBLIC_ONLY = [
  '/sites/',
  '/location-box',
  '/espace',
  '/invitation-locataire/',
  '/sitemap.xml',
];

export function areaOf(pathname: string): Area {
  // `/gestion` seul aiguille selon le rôle : un locataire repart vers `/espace` sans quitter le site public.
  if (APP_ONLY.some((p) => pathname.startsWith(p))) return 'app';
  if (pathname === '/') return 'public';
  if (PUBLIC_ONLY.some((p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p)))
    return 'public';
  return 'both';
}

export function originsFrom(env: Record<string, string | undefined>): Origins | null {
  const pub = env.PUBLIC_ORIGIN?.replace(/\/$/, '');
  const app = env.APP_ORIGIN?.replace(/\/$/, '');
  return pub && app ? { public: pub, app } : null;
}

const hostOf = (origin: string) => new URL(origin).host;

export type Routing =
  | { kind: 'next'; noindex: boolean }
  | { kind: 'redirect'; to: string }
  | { kind: 'robots-app' }
  | { kind: 'not-found' };

/**
 * Que faire d'une requête : la servir, la renvoyer vers l'autre domaine, ou répondre directement.
 * `host` est l'en-tête Host reçu (Traefik le transmet tel quel).
 */
export function route(origins: Origins, host: string, pathname: string, search = ''): Routing {
  const publicHost = hostOf(origins.public);
  if (host === `www.${publicHost}`)
    return { kind: 'redirect', to: `${origins.public}${pathname}${search}` };

  const onApp = host === hostOf(origins.app);
  if (onApp) {
    if (pathname === '/robots.txt') return { kind: 'robots-app' };
    if (pathname === '/sitemap.xml') return { kind: 'not-found' };
  }
  const area = areaOf(pathname);
  // L'accueil de app.loumybox.fr reste la porte de l'espace de gestion (voir le middleware).
  if (onApp && area === 'public' && pathname !== '/')
    return { kind: 'redirect', to: `${origins.public}${pathname}${search}` };
  // Tout autre hôte (loumybox.fr, adresse IP…) est traité comme le site public.
  if (!onApp && area === 'app')
    return { kind: 'redirect', to: `${origins.app}${pathname}${search}` };
  return { kind: 'next', noindex: onApp };
}

export const APP_ROBOTS = 'User-agent: *\nDisallow: /\n';
