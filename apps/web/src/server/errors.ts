import 'server-only';
import type { ApiErrorBody } from '@loumybox/shared';
import { NextResponse } from 'next/server';

export const errorResponse = (status: number, code: string, message: string) =>
  NextResponse.json<ApiErrorBody>({ error: { code, message } }, { status });

/** Textes de la charte éditoriale. */
export const sessionEnded = () =>
  errorResponse(401, 'SESSION_ENDED', 'Votre session a expiré. Reconnectez-vous pour continuer.');
export const serverError = () =>
  errorResponse(
    502,
    'API_UNREACHABLE',
    'Un problème est survenu de notre côté. Réessayez dans quelques instants.',
  );
export const csrfRefused = () =>
  errorResponse(403, 'FORBIDDEN', 'Requête refusée. Rechargez la page, puis réessayez.');
