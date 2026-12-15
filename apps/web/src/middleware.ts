import { type NextRequest, NextResponse } from 'next/server';
import { APP_ROBOTS, originsFrom, route } from '@/lib/domains';

// Mêmes noms que src/server/session.ts (le middleware ne peut pas importer de module serveur).
const REFRESH_COOKIE = 'lb_refresh';

/**
 * 1. Domaines (W22) : avec `PUBLIC_ORIGIN` et `APP_ORIGIN`, chaque page est servie sur son domaine
 *    et l'espace de gestion n'est jamais indexé. Voir `lib/domains.ts`.
 * 2. Session : l'espace de gestion et les invitations demandent une session, la page de connexion
 *    renvoie vers l'espace quand on est déjà connecté. La validité réelle de la session est
 *    vérifiée par l'API à la première requête ; ici, seule la présence du cookie compte.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const origins = originsFrom(process.env);
  let noindex = false;
  let publicHome = false;
  // Base des redirections : l'adresse vue par le visiteur. Derrière Traefik, `request.url` porte
  // l'adresse interne du serveur, pas le domaine demandé.
  let base = request.url;

  if (origins) {
    const routing = route(origins, request.headers.get('host') ?? '', pathname, search);
    if (routing.kind === 'redirect') return NextResponse.redirect(routing.to);
    if (routing.kind === 'robots-app')
      return new NextResponse(APP_ROBOTS, {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'x-robots-tag': 'noindex, nofollow',
        },
      });
    if (routing.kind === 'not-found')
      return new NextResponse(null, {
        status: 404,
        headers: { 'x-robots-tag': 'noindex, nofollow' },
      });
    noindex = routing.noindex;
    publicHome = !noindex && pathname === '/';
    base = noindex ? origins.app : origins.public;
  }

  const response = session(request, base, publicHome);
  if (noindex) response.headers.set('x-robots-tag', 'noindex, nofollow');
  return response;
}

function session(request: NextRequest, base: string, publicHome: boolean) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has(REFRESH_COOKIE);

  const privatePage = ['/gestion', '/espace', '/invitations/'].some((p) => pathname.startsWith(p));
  if (privatePage && !signedIn) {
    const url = new URL('/connexion', base);
    url.searchParams.set('suite', `${pathname}${search}`);
    return NextResponse.redirect(url);
  }
  // L'accueil du site public est une vraie page ; sur un seul domaine, ou sur app.loumybox.fr,
  // l'accueil reste la porte de l'espace.
  if (pathname === '/' && publicHome) return NextResponse.next();
  if ((pathname === '/connexion' || pathname === '/inscription' || pathname === '/') && signedIn) {
    return NextResponse.redirect(new URL('/gestion', base));
  }
  if (pathname === '/') return NextResponse.redirect(new URL('/connexion', base));
  return NextResponse.next();
}

export const config = {
  // Lecture de PUBLIC_ORIGIN et APP_ORIGIN au démarrage du serveur, pas à la construction de l'image.
  runtime: 'nodejs',
  // Toutes les pages, pour poser `X-Robots-Tag` partout sur app.loumybox.fr ; pas les fichiers de Next.
  matcher: ['/((?!_next/static|_next/image).*)'],
};
