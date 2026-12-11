import { passwordForgotSchema, passwordResetSchema } from '@loumybox/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused, errorResponse, serverError } from '@/server/errors';
import { apiUrl, isCsrfSafe } from '@/server/session';

const SCHEMAS = { forgot: passwordForgotSchema, reset: passwordResetSchema } as const;

/**
 * Mot de passe oublié (`forgot`) et nouveau mot de passe (`reset`) : relais vers l'API, que le
 * relais général ne laisse pas passer (routes `/auth`). Aucun jeton de session ici.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const { action } = await params;
  if (action !== 'forgot' && action !== 'reset') {
    return errorResponse(404, 'NOT_FOUND', 'Introuvable.');
  }
  const input = SCHEMAS[action].safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return errorResponse(400, 'VALIDATION_ERROR', 'Vérifiez les informations saisies.');
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/auth/password/${action}`, {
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
  if (res.status === 204) return new NextResponse(null, { status: 204 });
  return new NextResponse(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}
