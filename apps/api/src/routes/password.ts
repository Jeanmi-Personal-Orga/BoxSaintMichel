import { passwordForgotSchema, passwordResetSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { hashPassword } from '../auth/passwords.ts';
import { hashToken, newSecretToken } from '../auth/tokens.ts';
import { config } from '../config.ts';
import type { Mailer } from '../emails/mailer.ts';
import { passwordResetEmail } from '../emails/password.ts';
import { AppError, parse } from '../errors.ts';

const MINUTE = 60 * 1000;
/** Même limite que la connexion : 10 demandes par 15 minutes et par adresse IP. */
const rateLimit = { max: 10, timeWindow: '15 minutes' };

const invalidLink = () =>
  new AppError(
    400,
    'RESET_LINK_INVALID',
    "Ce lien n'est plus valable. Demandez un nouveau lien depuis la page de connexion.",
  );

/** Mot de passe oublié : un lien par email, valable une heure, à usage unique. */
export const passwordRoutes: FastifyPluginAsync<{ prisma: PrismaClient; mailer: Mailer }> = async (
  app,
  { prisma, mailer },
) => {
  /**
   * Toujours 204, que le compte existe ou non : la réponse ne dit pas quelles adresses ont un
   * compte. Un nouveau lien remplace les précédents.
   */
  app.post(
    '/auth/password/forgot',
    { config: { access: 'public', rateLimit } },
    async (request, reply) => {
      const { email } = parse(passwordForgotSchema, request.body);
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, firstName: true },
      });
      if (user) {
        const token = newSecretToken();
        await prisma.$transaction([
          prisma.passwordReset.deleteMany({ where: { userId: user.id, usedAt: null } }),
          prisma.passwordReset.create({
            data: {
              userId: user.id,
              tokenHash: hashToken(token),
              expiresAt: new Date(Date.now() + config.passwordResetTtlMinutes * MINUTE),
            },
          }),
        ]);
        await mailer
          .send(
            passwordResetEmail({
              to: user.email,
              firstName: user.firstName,
              link: `${config.webUrl}/mot-de-passe/${token}`,
              validMinutes: config.passwordResetTtlMinutes,
            }),
          )
          .catch((error: unknown) =>
            request.log.error({ err: error }, 'email de mot de passe non envoyé'),
          );
      }
      reply.code(204);
    },
  );

  /** Nouveau mot de passe : le lien est consommé et toutes les sessions sont fermées. */
  app.post(
    '/auth/password/reset',
    { config: { access: 'public', rateLimit } },
    async (request, reply) => {
      const { token, password } = parse(passwordResetSchema, request.body);
      const reset = await prisma.passwordReset.findUnique({
        where: { tokenHash: hashToken(token) },
        select: { id: true, userId: true, usedAt: true, expiresAt: true },
      });
      if (!reset || reset.usedAt || reset.expiresAt <= new Date()) throw invalidLink();
      const passwordHash = await hashPassword(password);
      await prisma.$transaction(async (tx) => {
        // Condition sur usedAt : deux envois simultanés du même lien ne passent pas tous les deux.
        const { count } = await tx.passwordReset.updateMany({
          where: { id: reset.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        if (count !== 1) throw invalidLink();
        await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
        // Supprimées et non révoquées : un ancien jeton qui revient (autre appareil) est inconnu,
        // et ne ferme pas la session ouverte ensuite avec le nouveau mot de passe.
        await tx.session.deleteMany({ where: { userId: reset.userId } });
        await tx.auditLog.create({
          data: {
            userId: reset.userId,
            action: 'PASSWORD_RESET',
            entityType: 'User',
            entityId: reset.userId,
          },
        });
      });
      reply.code(204);
    },
  );
};
