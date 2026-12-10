import { authTokensSchema, loginSchema } from '@loumybox/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { csrfRefused, errorResponse, serverError } from '@/server/errors';
import { apiUrl, isCsrfSafe, setSessionCookies } from '@/server/session';

/** Connexion : l'API donne les jetons, ils partent dans les cookies httpOnly, jamais à la page. */
export async function POST(request: NextRequest) {
  if (!isCsrfSafe(request)) return csrfRefused();
  const input = loginSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return errorResponse(400, 'VALIDATION_ERROR', 'Indiquez votre email et votre mot de passe.');
  }
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // Limite de tentatives de l'API : par adresse du visiteur, pas celle du serveur Next.
        'x-forwarded-for': request.headers.get('x-forwarded-for') ?? '',
      },
      body: JSON.stringify(input.data),
      cache: 'no-store',
    });
  } catch {
    return serverError();
  }
  if (!res.ok) {
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: { 'content-type': 'application/json' },
    });
  }
  const tokens = authTokensSchema.parse(await res.json());
  const response = NextResponse.json({ ok: true });
  setSessionCookies(response, tokens);
  return response;
}
