import { passwordChangeSchema, profileSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { hashPassword, verifyPassword } from '../auth/passwords.ts';
import { AppError, parse, unauthorized } from '../errors.ts';
import { issueTokens } from './auth.ts';

/** Même limite que la connexion : 10 essais du mot de passe actuel par 15 minutes. */
const passwordRateLimit = { max: 10, timeWindow: '15 minutes' };

export const meRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (app, { prisma }) => {
  async function me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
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
        // Nouvelle adresse en attente de confirmation (W20).
        emailChanges: {
          where: { usedAt: null, revert: false, expiresAt: { gt: new Date() } },
          select: { newEmail: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    // Compte supprimé alors que son jeton d'accès court encore.
    if (!user) throw unauthorized();
    const { memberships, _count, emailChanges, ...profile } = user;
    return {
      ...profile,
      pendingEmail: emailChanges[0]?.newEmail ?? null,
      companies: memberships.map((m) => ({ ...m.company, role: m.role })),
      isTenant: _count.tenantProfiles > 0,
    };
  }

  /** Profil et sociétés de l'utilisateur, avec son rôle dans chacune (spécification de l'API). */
  app.get('/me', { config: { access: 'user' } }, async (request) => me(request.userId));

  /**
   * Nom et téléphone (maquette « Paramètres »). Ils apparaissent sur les quittances et les emails
   * envoyés aux locataires.
   */
  app.patch('/me', { config: { access: 'user' } }, async (request) => {
    const input = parse(profileSchema, request.body);
    await prisma.user.update({ where: { id: request.userId }, data: input });
    return me(request.userId);
  });

  /**
   * Nouveau mot de passe, avec l'actuel. Toutes les sessions sont fermées (un autre appareil
   * connecté doit se reconnecter) ; la réponse ouvre une nouvelle session pour celui-ci.
   */
  app.post(
    '/me/password',
    { config: { access: 'user', rateLimit: passwordRateLimit } },
    async (request) => {
      const { currentPassword, newPassword } = parse(passwordChangeSchema, request.body);
      const user = await prisma.user.findUnique({
        where: { id: request.userId },
        select: { passwordHash: true },
      });
      if (!user) throw unauthorized();
      if (!(await verifyPassword(user.passwordHash, currentPassword))) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Mot de passe actuel incorrect.', [
          { path: 'currentPassword', message: 'Mot de passe actuel incorrect.' },
        ]);
      }
      const passwordHash = await hashPassword(newPassword);
      return prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: request.userId }, data: { passwordHash } });
        // Supprimées et non révoquées : un ancien jeton qui revient est inconnu, et ne déclenche pas
        // la fermeture de toutes les sessions (vol présumé), qui fermerait aussi la nouvelle.
        await tx.session.deleteMany({ where: { userId: request.userId } });
        await tx.auditLog.create({
          data: {
            userId: request.userId,
            action: 'PASSWORD_CHANGED',
            entityType: 'User',
            entityId: request.userId,
          },
        });
        return issueTokens(app, tx, request.userId);
      });
    },
  );
};
