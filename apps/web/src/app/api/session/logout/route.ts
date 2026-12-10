import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused } from '@/server/errors';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  apiUrl,
  clearSessionCookies,
  isCsrfSafe,
  refreshSession,
} from '@/server/session';

/**
 * Déconnexion : le jeton de renouvellement est révoqué côté API (il faut pour cela un jeton
 * d'accès valable), puis les cookies sont effacés. Les cookies partent même si l'API ne répond pas.
 */
export async function POST(request: NextRequest) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  let toRevoke = refreshToken;
  if (refreshToken && !accessToken) {
    const refreshed = await refreshSession(refreshToken);
    if (refreshed.ok) {
      accessToken = refreshed.tokens.accessToken;
      toRevoke = refreshed.tokens.refreshToken;
    }
  }
  if (accessToken && toRevoke) {
    await fetch(`${apiUrl()}/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ refreshToken: toRevoke }),
      cache: 'no-store',
    }).catch(() => undefined);
  }
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookies(response);
  return response;
}
