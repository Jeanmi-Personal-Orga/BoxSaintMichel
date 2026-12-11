import { type NextRequest, NextResponse } from 'next/server';

// Mêmes noms que src/server/session.ts (le middleware ne peut pas importer de module serveur).
const REFRESH_COOKIE = 'lb_refresh';

/**
 * Aiguillage des pages : l'espace de gestion demande une session, la page de connexion
 * renvoie vers l'espace quand on est déjà connecté. La validité réelle de la session est
 * vérifiée par l'API à la première requête ; ici, seule la présence du cookie compte.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.has(REFRESH_COOKIE);

  if (pathname.startsWith('/gestion') && !signedIn) {
    const url = new URL('/connexion', request.url);
    url.searchParams.set('suite', `${pathname}${search}`);
    return NextResponse.redirect(url);
  }
  if ((pathname === '/connexion' || pathname === '/') && signedIn) {
    return NextResponse.redirect(new URL('/gestion', request.url));
  }
  if (pathname === '/') return NextResponse.redirect(new URL('/connexion', request.url));
  return NextResponse.next();
}

export const config = { matcher: ['/', '/connexion', '/gestion/:path*'] };
