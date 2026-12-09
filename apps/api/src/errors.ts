import { Prisma } from '@prisma/client';
import type { ApiErrorCode } from '@loumybox/shared';
import type { z } from 'zod';

/** Erreur métier renvoyée au client sous la forme `{ error: { code, message, details } }`. */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly details: unknown;

  constructor(statusCode: number, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const unauthorized = (message = 'Connexion requise.') =>
  new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = () =>
  new AppError(403, 'FORBIDDEN', 'Votre rôle dans cette société ne permet pas cette action.');
export const notFound = (message = 'Introuvable.') => new AppError(404, 'NOT_FOUND', message);

/** Valide des données avec un schéma Zod de packages/shared ; 400 avec le détail sinon. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Données invalides.',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

/** Violation d'une contrainte d'unicité (Prisma P2002). */
export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
