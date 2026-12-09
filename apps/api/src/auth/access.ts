import type { CompanyRole } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { AppError, forbidden, notFound, unauthorized } from '../errors.ts';

/**
 * Accès d'une route, déclaré dans `config.access` :
 *  - 'public'           : sans connexion ;
 *  - 'user'             : tout utilisateur connecté (« Tous » dans la spécification) ;
 *  - ['OWNER', …]       : membres de la société `:companyId` ayant l'un de ces rôles.
 * Une route sans `config.access` fait échouer le démarrage : aucune route n'est ouverte par oubli.
 */
export type Access = 'public' | 'user' | readonly CompanyRole[];

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
  }
  interface FastifyRequest {
    /** Utilisateur connecté (routes 'user' et société). */
    userId: string;
    /** Adhésion à la société de la route (routes société). */
    membership: { id: string; companyId: string; role: CompanyRole };
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

/** Lit et vérifie le jeton d'accès de l'en-tête Authorization. */
export function readAccessToken(app: FastifyInstance, authorization: string | undefined) {
  if (!authorization?.startsWith('Bearer ')) throw unauthorized();
  try {
    return app.jwt.verify<{ sub: string }>(authorization.slice('Bearer '.length));
  } catch (error) {
    if ((error as { code?: string }).code === 'FAST_JWT_EXPIRED') {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Session expirée, reconnectez-vous.');
    }
    throw unauthorized('Jeton invalide.');
  }
}

export const accessControl = fp<{ prisma: PrismaClient }>(async (app, { prisma }) => {
  app.decorateRequest('userId', '');
  app.decorateRequest('membership', null as never);

  app.addHook('onRoute', (route) => {
    if (route.config?.access === undefined) {
      throw new Error(`Route ${route.method} ${route.url} sans config.access`);
    }
    const roles = route.config.access;
    if (Array.isArray(roles) && !route.url.includes(':companyId')) {
      throw new Error(`Route ${route.method} ${route.url} : rôles de société sans :companyId`);
    }
  });

  app.addHook('preHandler', async (request) => {
    const access = request.routeOptions.config.access;
    // Pas de route trouvée (404) : rien à contrôler.
    if (access === undefined || access === 'public') return;

    request.userId = readAccessToken(app, request.headers.authorization).sub;
    if (access === 'user') return;

    const { companyId } = request.params as { companyId: string };
    const membership = await prisma.membership.findUnique({
      where: { userId_companyId: { userId: request.userId, companyId } },
      select: { id: true, companyId: true, role: true },
    });
    // Non membre (locataire compris) : on ne révèle pas que la société existe.
    if (!membership) throw notFound('Société introuvable.');
    if (!access.includes(membership.role)) throw forbidden();
    request.membership = membership;
  });
});
