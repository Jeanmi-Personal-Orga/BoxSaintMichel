import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { unauthorized } from '../errors.ts';

export const meRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (app, { prisma }) => {
  /** Profil et sociétés de l'utilisateur, avec son rôle dans chacune (spécification de l'API). */
  app.get('/me', { config: { access: 'user' } }, async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        memberships: {
          select: { role: true, company: { select: { id: true, name: true, onboardedAt: true } } },
          orderBy: { company: { name: 'asc' } },
        },
        _count: { select: { tenantProfiles: true } },
      },
    });
    // Compte supprimé alors que son jeton d'accès court encore.
    if (!user) throw unauthorized();
    const { memberships, _count, ...profile } = user;
    return {
      ...profile,
      companies: memberships.map((m) => ({ ...m.company, role: m.role })),
      isTenant: _count.tenantProfiles > 0,
    };
  });
};
