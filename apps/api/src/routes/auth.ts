import { type AuthTokens, loginSchema, refreshSchema, registerSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { hashPassword, verifyPassword } from '../auth/passwords.ts';
import { hashToken, newSecretToken } from '../auth/tokens.ts';
import { config } from '../config.ts';
import { AppError, parse } from '../errors.ts';

const DAY = 24 * 60 * 60 * 1000;

/** Limite de la spécification : 10 tentatives par 15 minutes et par adresse IP. */
const loginRateLimit = { max: 10, timeWindow: '15 minutes' };

const invalidRefresh = () =>
  new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session expirée, reconnectez-vous.');

export async function issueTokens(
  app: FastifyInstance,
  prisma: Pick<PrismaClient, 'session'>,
  userId: string,
): Promise<AuthTokens> {
  const refreshToken = newSecretToken();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + config.refreshTokenTtlDays * DAY),
    },
  });
  return {
    accessToken: app.jwt.sign({ sub: userId }, { expiresIn: config.accessTokenTtlSeconds }),
    expiresIn: config.accessTokenTtlSeconds,
    refreshToken,
  };
}

export const authRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (app, { prisma }) => {
  app.post(
    '/auth/register',
    { config: { access: 'public', rateLimit: loginRateLimit } },
    async (request, reply) => {
      const input = parse(registerSchema, request.body);
      if (await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
        throw new AppError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cette adresse email.');
      }
      const user = await prisma.user.create({
        data: {
          email: input.email,
          passwordHash: await hashPassword(input.password),
          firstName: input.firstName,
          lastName: input.lastName,
          acceptedTermsAt: new Date(),
        },
      });
      reply.code(201);
      return issueTokens(app, prisma, user.id);
    },
  );

  app.post(
    '/auth/login',
    { config: { access: 'public', rateLimit: loginRateLimit } },
    async (request) => {
      const input = parse(loginSchema, request.body);
      const user = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true, passwordHash: true },
      });
      if (!(await verifyPassword(user?.passwordHash ?? null, input.password)) || !user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email ou mot de passe incorrect.');
      }
      return issueTokens(app, prisma, user.id);
    },
  );

  // Rotation : chaque renouvellement invalide l'ancien jeton. Un jeton déjà utilisé qui revient
  // signale un vol possible : toutes les sessions de l'utilisateur sont fermées.
  app.post(
    '/auth/refresh',
    { config: { access: 'public', rateLimit: loginRateLimit } },
    async (request) => {
      const { refreshToken } = parse(refreshSchema, request.body);
      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(refreshToken) },
      });
      if (!session) throw invalidRefresh();
      if (session.revokedAt) {
        await prisma.session.updateMany({
          where: { userId: session.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw invalidRefresh();
      }
      if (session.expiresAt <= new Date()) throw invalidRefresh();

      return prisma.$transaction(async (tx) => {
        // Condition sur revokedAt : deux renouvellements simultanés ne passent pas tous les deux.
        const { count } = await tx.session.updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (count !== 1) throw invalidRefresh();
        return issueTokens(app, tx, session.userId);
      });
    },
  );

  app.post('/auth/logout', { config: { access: 'user' } }, async (request, reply) => {
    const { refreshToken } = parse(refreshSchema, request.body);
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(refreshToken), userId: request.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    reply.code(204);
  });
};
