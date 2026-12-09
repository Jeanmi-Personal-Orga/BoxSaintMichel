import { invitationCreateSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { hashToken, newSecretToken } from '../auth/tokens.ts';
import { config } from '../config.ts';
import { invitationEmail } from '../emails/invitation.ts';
import type { Mailer } from '../emails/mailer.ts';
import { AppError, notFound, parse, unauthorized } from '../errors.ts';

const DAY = 24 * 60 * 60 * 1000;

const invitationSelect = {
  id: true,
  email: true,
  role: true,
  expiresAt: true,
  createdAt: true,
} as const;

const pending = () => ({ acceptedAt: null, expiresAt: { gt: new Date() } });

const invalidInvitation = () =>
  new AppError(
    404,
    'INVITATION_INVALID',
    "Cette invitation n'est plus valable. Demandez une nouvelle invitation.",
  );

export const invitationRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
}> = async (app, { prisma, mailer }) => {
  /** Invite par email ; une nouvelle invitation à la même adresse remplace l'ancienne. */
  app.post(
    '/companies/:companyId/invitations',
    { config: { access: ['OWNER'] } },
    async (request, reply) => {
      const { email, role } = parse(invitationCreateSchema, request.body);
      const { companyId } = request.membership;
      const alreadyMember = await prisma.membership.findFirst({
        where: { companyId, user: { email } },
        select: { id: true },
      });
      if (alreadyMember) {
        throw new AppError(409, 'ALREADY_MEMBER', 'Cette personne est déjà membre de la société.');
      }

      const token = newSecretToken();
      const [invitation, company, inviter] = await prisma.$transaction(async (tx) => {
        await tx.invitation.deleteMany({ where: { companyId, email, acceptedAt: null } });
        return Promise.all([
          tx.invitation.create({
            data: {
              companyId,
              email,
              role,
              tokenHash: hashToken(token),
              expiresAt: new Date(Date.now() + config.invitationTtlDays * DAY),
            },
            select: invitationSelect,
          }),
          tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } }),
          tx.user.findUniqueOrThrow({
            where: { id: request.userId },
            select: { firstName: true, lastName: true },
          }),
        ]);
      });

      await mailer.send(
        invitationEmail({
          to: email,
          companyName: company.name,
          inviterName: `${inviter.firstName} ${inviter.lastName}`,
          role,
          link: `${config.webUrl}/invitations/${token}`,
          validDays: config.invitationTtlDays,
        }),
      );
      reply.code(201);
      return invitation;
    },
  );

  app.get(
    '/companies/:companyId/invitations',
    { config: { access: ['OWNER'] } },
    async (request) => ({
      items: await prisma.invitation.findMany({
        where: { companyId: request.membership.companyId, ...pending() },
        select: invitationSelect,
        orderBy: { createdAt: 'desc' },
      }),
      nextCursor: null,
    }),
  );

  app.delete(
    '/companies/:companyId/invitations/:invitationId',
    { config: { access: ['OWNER'] } },
    async (request, reply) => {
      const { invitationId } = request.params as { invitationId: string };
      const { count } = await prisma.invitation.deleteMany({
        where: { id: invitationId, companyId: request.membership.companyId, acceptedAt: null },
      });
      if (count === 0) throw notFound('Invitation introuvable.');
      reply.code(204);
    },
  );

  /** Invitations en attente adressées à l'email de l'utilisateur connecté. */
  app.get('/invitations', { config: { access: 'user' } }, async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { email: true },
    });
    if (!user) throw unauthorized();
    return {
      items: await prisma.invitation.findMany({
        where: { email: user.email, ...pending() },
        select: { ...invitationSelect, company: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      nextCursor: null,
    };
  });

  /**
   * Accepte une invitation avec le jeton reçu par email. Le compte connecté doit avoir l'adresse
   * invitée : le jeton seul ne suffit pas, l'adresse seule non plus.
   */
  app.post('/invitations/:token/accept', { config: { access: 'user' } }, async (request) => {
    const { token } = request.params as { token: string };
    const invitation = await prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) {
      throw invalidInvitation();
    }
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { email: true },
    });
    if (!user) throw unauthorized();
    if (user.email !== invitation.email) {
      throw new AppError(
        403,
        'INVITATION_EMAIL_MISMATCH',
        `Cette invitation a été envoyée à ${invitation.email}. Connectez-vous avec cette adresse pour l'accepter.`,
      );
    }

    return prisma.$transaction(async (tx) => {
      // Condition sur acceptedAt : deux acceptations simultanées ne passent pas toutes les deux.
      const { count } = await tx.invitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (count !== 1) throw invalidInvitation();
      // Déjà membre (invité par ailleurs entre-temps) : le rôle existant est conservé.
      const membership = await tx.membership.upsert({
        where: { userId_companyId: { userId: request.userId, companyId: invitation.companyId } },
        create: { userId: request.userId, companyId: invitation.companyId, role: invitation.role },
        update: {},
        select: { role: true, company: { select: { id: true, name: true } } },
      });
      return { ...membership.company, role: membership.role };
    });
  });
};
