import { emailConfirmSchema, type EmailConfirmResult } from '@loumybox/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused, errorResponse, serverError } from '@/server/errors';
import { apiUrl, clearSessionCookies, isCsrfSafe } from '@/server/session';

/**
 * Lien de confirmation d'une nouvelle adresse email (W20) : relais vers l'API, que le relais
 * général ne laisse pas passer (routes `/auth`). Il peut être ouvert sans session. Un lien
 * d'annulation ferme toutes les sessions : les cookies de ce navigateur partent aussi.
 */
export async function POST(request: NextRequest) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const input = emailConfirmSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return errorResponse(400, 'VALIDATION_ERROR', 'Vérifiez les informations saisies.');
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/auth/email/confirm`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': request.headers.get('x-forwarded-for') ?? '',
      },
      body: JSON.stringify(input.data),
      cache: 'no-store',
    });
  } catch {
    return serverError();
  }
  if (res.status >= 500) return serverError();
  const body = await res.text();
  const response = new NextResponse(body, {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
  if (res.ok && (JSON.parse(body) as EmailConfirmResult).reverted) clearSessionCookies(response);
  return response;
}
