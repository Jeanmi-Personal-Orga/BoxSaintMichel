import { authTokensSchema, registerSchema } from '@loumybox/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused, errorResponse, serverError } from '@/server/errors';
import { apiUrl, isCsrfSafe, setSessionCookies } from '@/server/session';

/** Création de compte : comme la connexion, les jetons partent dans les cookies httpOnly. */
export async function POST(request: NextRequest) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const input = registerSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return errorResponse(400, 'VALIDATION_ERROR', 'Vérifiez les informations saisies.');
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/auth/register`, {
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
  if (!res.ok) {
    if (res.status >= 500) return serverError();
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: { 'content-type': 'application/json' },
    });
  }
  const tokens = authTokensSchema.parse(await res.json());
  const response = NextResponse.json({ ok: true }, { status: 201 });
  setSessionCookies(response, tokens);
  return response;
}
