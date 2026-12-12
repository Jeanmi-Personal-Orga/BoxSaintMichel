import {
  EMAIL_CHANGE_TTL_HOURS,
  EMAIL_REVERT_TTL_DAYS,
  emailChangeSchema,
  emailConfirmSchema,
  type EmailConfirmResult,
} from '@loumybox/shared';
import { Prisma, type PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { verifyPassword } from '../auth/passwords.ts';
import { hashToken, newSecretToken } from '../auth/tokens.ts';
import { config } from '../config.ts';
import { emailChangeConfirmEmail, emailChangedNoticeEmail } from '../emails/email-change.ts';
import type { Mailer } from '../emails/mailer.ts';
import { AppError, parse, unauthorized } from '../errors.ts';

const HOUR = 60 * 60 * 1000;
/** Même limite que la connexion : 10 demandes par 15 minutes. */
const rateLimit = { max: 10, timeWindow: '15 minutes' };

const emailTaken = () =>
  new AppError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cette adresse email.', [
    { path: 'newEmail', message: 'Un compte existe déjà avec cette adresse email.' },
  ]);
const invalidLink = () =>
  new AppError(
    400,
    'EMAIL_LINK_INVALID',
    "Ce lien n'est plus valable. Refaites la demande depuis les paramètres de votre compte.",
  );
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * Changer son adresse email (W20). La nouvelle ne remplace l'ancienne qu'une fois le lien envoyé
 * à la nouvelle ouvert : une faute de frappe ne fait pas perdre le compte. L'ancienne adresse est
 * prévenue ensuite, avec un lien pour annuler.
 */
export const emailChangeRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
}> = async (app, { prisma, mailer }) => {
  /** Demande : mot de passe actuel exigé ; une nouvelle demande remplace la précédente. */
  app.post('/me/email', { config: { access: 'user', rateLimit } }, async (request, reply) => {
    const { newEmail, currentPassword } = parse(emailChangeSchema, request.body);
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { email: true, firstName: true, passwordHash: true },
    });
    if (!user) throw unauthorized();
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Mot de passe actuel incorrect.', [
        { path: 'currentPassword', message: 'Mot de passe actuel incorrect.' },
      ]);
    }
    if (newEmail === user.email) {
      throw new AppError(400, 'VALIDATION_ERROR', 'C’est déjà l’adresse de votre compte.', [
        { path: 'newEmail', message: 'C’est déjà l’adresse de votre compte.' },
      ]);
    }
    // Même réponse qu'à l'inscription : l'adresse d'un autre compte n'est pas reprise.
    if (await prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } })) {
      throw emailTaken();
    }
    const token = newSecretToken();
    await prisma.$transaction([
      prisma.emailChange.deleteMany({
        where: { userId: request.userId, usedAt: null, revert: false },
      }),
      prisma.emailChange.create({
        data: {
          userId: request.userId,
          newEmail,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + EMAIL_CHANGE_TTL_HOURS * HOUR),
        },
      }),
    ]);
    try {
      await mailer.send(
        emailChangeConfirmEmail({
          to: newEmail,
          firstName: user.firstName,
          link: `${config.webUrl}/email/${token}`,
          validHours: EMAIL_CHANGE_TTL_HOURS,
        }),
      );
    } catch (error) {
      request.log.error({ err: error }, 'email de confirmation non envoyé');
      await prisma.emailChange.deleteMany({ where: { tokenHash: hashToken(token) } });
      throw new AppError(
        502,
        'EMAIL_NOT_SENT',
        "L'email n'est pas parti. Réessayez dans quelques minutes.",
      );
    }
    reply.code(202);
    return { pendingEmail: newEmail };
  });

  /** Annule la demande en attente : l'adresse actuelle reste. */
  app.delete('/me/email', { config: { access: 'user' } }, async (request, reply) => {
    await prisma.emailChange.deleteMany({
      where: { userId: request.userId, usedAt: null, revert: false },
    });
    reply.code(204);
  });

  /**
   * Lien ouvert (sans session : il peut l'être depuis un autre appareil). Le jeton est consommé,
   * l'adresse remplacée, celle des fiches locataire du compte aussi.
   * Lien d'annulation (`revert`) : l'ancienne adresse revient et toutes les sessions sont fermées.
   */
  app.post(
    '/auth/email/confirm',
    { config: { access: 'public', rateLimit } },
    async (request): Promise<EmailConfirmResult> => {
      const { token } = parse(emailConfirmSchema, request.body);
      const change = await prisma.emailChange.findUnique({
        where: { tokenHash: hashToken(token) },
        select: {
          id: true,
          userId: true,
          newEmail: true,
          revert: true,
          usedAt: true,
          expiresAt: true,
          user: { select: { email: true, firstName: true } },
        },
      });
      if (!change || change.usedAt || change.expiresAt <= new Date()) throw invalidLink();
      const oldEmail = change.user.email;
      const revertToken = change.revert ? null : newSecretToken();
      try {
        await prisma.$transaction(async (tx) => {
          // Condition sur usedAt : deux ouvertures simultanées du même lien ne passent pas toutes deux.
          const { count } = await tx.emailChange.updateMany({
            where: { id: change.id, usedAt: null },
            data: { usedAt: new Date() },
          });
          if (count !== 1) throw invalidLink();
          await tx.user.update({ where: { id: change.userId }, data: { email: change.newEmail } });
          // Les fiches locataire suivent : relances et quittances partent à la bonne adresse.
          await tx.tenant.updateMany({
            where: { userId: change.userId },
            data: { email: change.newEmail },
          });
          // Les autres demandes en attente n'ont plus lieu d'être (une annulation les retire toutes).
          await tx.emailChange.deleteMany({
            where: {
              userId: change.userId,
              usedAt: null,
              ...(change.revert ? {} : { revert: false }),
            },
          });
          if (revertToken) {
            await tx.emailChange.create({
              data: {
                userId: change.userId,
                newEmail: oldEmail,
                revert: true,
                tokenHash: hashToken(revertToken),
                expiresAt: new Date(Date.now() + EMAIL_REVERT_TTL_DAYS * 24 * HOUR),
              },
            });
          } else {
            // Annulation : la personne qui avait changé l'adresse est déconnectée partout.
            await tx.session.deleteMany({ where: { userId: change.userId } });
          }
          await tx.auditLog.create({
            data: {
              userId: change.userId,
              action: change.revert ? 'EMAIL_CHANGE_REVERTED' : 'EMAIL_CHANGED',
              entityType: 'User',
              entityId: change.userId,
            },
          });
        });
      } catch (error) {
        // Adresse prise par un autre compte entre la demande et la confirmation.
        if (isUniqueViolation(error)) {
          throw new AppError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cette adresse email.');
        }
        throw error;
      }
      if (revertToken) {
        await mailer
          .send(
            emailChangedNoticeEmail({
              to: oldEmail,
              firstName: change.user.firstName,
              newEmail: change.newEmail,
              revertLink: `${config.webUrl}/email/${revertToken}`,
              validDays: EMAIL_REVERT_TTL_DAYS,
            }),
          )
          .catch((error: unknown) =>
            request.log.error({ err: error }, 'avis de changement d’adresse non envoyé'),
          );
      }
      return { email: change.newEmail, reverted: change.revert };
    },
  );
};
