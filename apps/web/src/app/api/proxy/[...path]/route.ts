import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused, errorResponse, serverError, sessionEnded } from '@/server/errors';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  apiUrl,
  clearSessionCookies,
  isCsrfSafe,
  refreshSession,
  setSessionCookies,
} from '@/server/session';
import { type AuthTokens, authTokensSchema } from '@loumybox/shared';

/**
 * Relais vers l'API : `/api/proxy/companies/…` → `API/companies/…`, avec le jeton d'accès
 * des cookies. Jeton absent ou expiré : un renouvellement, puis la requête repart une fois.
 * Les routes d'authentification ne passent pas ici (jetons hors de portée de la page).
 */
const FORWARDED_REQUEST_HEADERS = ['content-type', 'accept'];
const FORWARDED_RESPONSE_HEADERS = [
  'content-type',
  'content-disposition',
  'cache-control',
  'x-content-type-options',
  'content-security-policy',
];

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, { params }: Context) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const { path } = await params;
  if (path[0] === 'auth') return errorResponse(404, 'NOT_FOUND', 'Introuvable.');

  const target = `${apiUrl()}/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const send = (accessToken: string | undefined) => {
    const headers = new Headers();
    for (const name of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const forwardedFor = request.headers.get('x-forwarded-for');
    if (forwardedFor) headers.set('x-forwarded-for', forwardedFor);
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    return fetch(target, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
    });
  };

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  let renewed: AuthTokens | null = null;

  const renew = async () => {
    if (!refreshToken) return 'ended' as const;
    const result = await refreshSession(refreshToken);
    if (result.ok) {
      renewed = result.tokens;
      accessToken = result.tokens.accessToken;
      return 'ok' as const;
    }
    return result.ended ? ('ended' as const) : ('unreachable' as const);
  };

  try {
    if (!accessToken && refreshToken) {
      const state = await renew();
      if (state === 'unreachable') return serverError();
    }
    let res = await send(accessToken);
    if (res.status === 401 && refreshToken && !renewed) {
      const code = await res
        .clone()
        .json()
        .then((b: { error?: { code?: string } }) => b.error?.code)
        .catch(() => undefined);
      if (code === 'TOKEN_EXPIRED' || code === 'UNAUTHORIZED') {
        const state = await renew();
        if (state === 'unreachable') return serverError();
        if (state === 'ok') res = await send(accessToken);
      }
    }

    if (res.status === 401) {
      // Plus de session valable : la page renvoie vers la connexion.
      const response = sessionEnded();
      clearSessionCookies(response);
      return response;
    }

    // Changement de mot de passe : l'API ferme toutes les sessions et en ouvre une nouvelle.
    // Ses jetons vont dans les cookies, jamais à la page.
    if (path.join('/') === 'me/password' && res.ok) {
      const tokens = authTokensSchema.parse(await res.json());
      const response = NextResponse.json({ ok: true });
      setSessionCookies(response, tokens);
      return response;
    }

    const headers = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = res.headers.get(name);
      if (value) headers.set(name, value);
    }
    const response = new NextResponse(res.status === 204 ? null : res.body, {
      status: res.status,
      headers,
    });
    if (renewed) {
      setSessionCookies(response, renewed);
    }
    return response;
  } catch {
    return serverError();
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
