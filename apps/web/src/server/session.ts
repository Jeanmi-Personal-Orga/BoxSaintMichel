import 'server-only';
import { type AuthTokens, authTokensSchema } from '@loumybox/shared';
import type { NextRequest, NextResponse } from 'next/server';

/**
 * Session du site : les jetons de l'API restent dans des cookies httpOnly, jamais lisibles par
 * le JavaScript de la page. Le navigateur parle au relais `/api/proxy`, qui ajoute le jeton
 * d'accès et le renouvelle au besoin.
 */
export const ACCESS_COOKIE = 'lb_access';
export const REFRESH_COOKIE = 'lb_refresh';
/** En-tête exigé sur les requêtes qui modifient : une autre origine ne peut pas l'envoyer (CSRF). */
export const CSRF_HEADER = 'x-loumybox';

const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60;
/** Marge : le cookie du jeton d'accès disparaît un peu avant que l'API le refuse. */
const ACCESS_MARGIN_SECONDS = 30;

/** Adresse de l'API vue du serveur Next (nom du service dans Docker). */
export const apiUrl = () =>
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  // Deux domaines (W22) : `loumybox.fr` partage la session avec `app.loumybox.fr`, pour qu'un
  // propriétaire connecté sur le site public arrive connecté dans son espace.
  ...(process.env.SESSION_COOKIE_DOMAIN ? { domain: process.env.SESSION_COOKIE_DOMAIN } : {}),
};

export function setSessionCookies(response: NextResponse, tokens: AuthTokens) {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    maxAge: Math.max(tokens.expiresIn - ACCESS_MARGIN_SECONDS, 1),
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieOptions,
    maxAge: REFRESH_TTL_SECONDS,
  });
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
}

/** Requête qui modifie sans l'en-tête du site : refusée. */
export const isCsrfSafe = (request: NextRequest) =>
  ['GET', 'HEAD'].includes(request.method) || request.headers.get(CSRF_HEADER) === '1';

export type RefreshResult = { ok: true; tokens: AuthTokens } | { ok: false; ended: boolean };

/**
 * Renouvellements en cours ou tout juste faits, par jeton de renouvellement.
 *
 * L'API change le jeton à chaque renouvellement et, si un ancien jeton revient, ferme toutes
 * les sessions de l'utilisateur (vol présumé). Or plusieurs requêtes d'une même page, ou deux
 * onglets, peuvent arriver ensemble avec le même ancien jeton : elles partagent ici un seul
 * renouvellement, et celles qui arrivent juste après reçoivent le même résultat.
 * Le site tourne en un seul processus (Raspberry Pi) : une mémoire locale suffit.
 */
const RECENT_MS = 60_000;
type Pending = { promise: Promise<RefreshResult>; at: number };
const store = globalThis as typeof globalThis & { __loumyboxRefresh?: Map<string, Pending> };
const refreshes = (store.__loumyboxRefresh ??= new Map());

export function refreshSession(refreshToken: string, fetchImpl = fetch): Promise<RefreshResult> {
  const now = Date.now();
  for (const [key, entry] of refreshes) if (now - entry.at > RECENT_MS) refreshes.delete(key);
  const existing = refreshes.get(refreshToken);
  if (existing) return existing.promise;

  const promise = (async (): Promise<RefreshResult> => {
    try {
      const res = await fetchImpl(`${apiUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (res.ok) return { ok: true, tokens: authTokensSchema.parse(await res.json()) };
      // Seul un refus de l'API met fin à la session ; une panne laisse réessayer.
      return { ok: false, ended: res.status === 401 };
    } catch {
      return { ok: false, ended: false };
    }
  })();
  refreshes.set(refreshToken, { promise, at: now });
  // Un échec passager ne doit pas rester en mémoire : on réessaiera.
  void promise.then((r) => {
    if (!r.ok && !r.ended) refreshes.delete(refreshToken);
  });
  return promise;
}
