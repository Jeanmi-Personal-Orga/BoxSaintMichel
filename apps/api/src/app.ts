import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import type { ApiErrorBody } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import Fastify, { type FastifyError } from 'fastify';
import { accessControl, readAccessToken } from './auth/access.ts';
import { config } from './config.ts';
import { createSmtpMailer, type Mailer } from './emails/mailer.ts';
import { AppError } from './errors.ts';
import { createDiskStorage, type FileStorage } from './files/storage.ts';
import { authRoutes } from './routes/auth.ts';
import { companyRoutes } from './routes/companies.ts';
import { dashboardRoutes } from './routes/dashboard.ts';
import { documentRoutes } from './routes/documents.ts';
import { healthRoutes } from './routes/health.ts';
import { invitationRoutes } from './routes/invitations.ts';
import { onboardingRoutes } from './routes/onboarding.ts';
import { passwordRoutes } from './routes/password.ts';
import { leaseRoutes } from './routes/leases.ts';
import { paymentRoutes } from './routes/payments.ts';
import { memberRoutes } from './routes/members.ts';
import { meRoutes } from './routes/me.ts';
import { emailChangeRoutes } from './routes/email-change.ts';
import { applicationRoutes } from './routes/applications.ts';
import { candidateDocumentRoutes } from './routes/candidate-documents.ts';
import { tenantPortalRoutes } from './routes/tenant-portal.ts';
import { emailRoutes } from './routes/emails.ts';
import { visitRoutes } from './routes/visits.ts';
import { publicRoutes } from './routes/public.ts';
import { siteRoutes } from './routes/sites.ts';
import { tenantRoutes } from './routes/tenants.ts';

export type AppOptions = {
  prisma: PrismaClient;
  /** Par défaut : requête `SELECT 1` sur la base. */
  pingDatabase?: () => Promise<void>;
  /** Par défaut : SMTP (Mailpit en développement). */
  mailer?: Mailer;
  /** Par défaut : fichiers sur le disque, dans `config.filesDir`. */
  storage?: FileStorage;
};

const errorBody = (code: string, message: string, details?: unknown): ApiErrorBody => ({
  error: { code, message, ...(details === undefined ? {} : { details }) },
});

/** Construit l'application Fastify. Prisma est injecté pour pouvoir tester avec une base dédiée. */
export function buildApp({
  prisma,
  pingDatabase,
  mailer = createSmtpMailer(),
  storage = createDiskStorage(config.filesDir),
}: AppOptions) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    trustProxy: config.trustProxy,
  });

  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send(errorBody(error.code, error.message, error.details));
    }
    if (error.statusCode === 429) {
      return reply
        .code(429)
        .send(
          errorBody('TOO_MANY_REQUESTS', 'Trop de tentatives, réessayez dans quelques minutes.'),
        );
    }
    if (error.statusCode === 413) {
      return reply
        .code(413)
        .send(errorBody('FILE_TOO_LARGE', 'Fichier trop lourd : réduisez-le avant de l’envoyer.'));
    }
    if (error.statusCode === 415) {
      return reply
        .code(415)
        .send(errorBody('UNSUPPORTED_MEDIA_TYPE', 'Format de fichier non accepté.'));
    }
    if (error.statusCode && error.statusCode < 500) {
      // Erreurs de Fastify : JSON illisible, corps trop gros, etc.
      return reply.code(error.statusCode).send(errorBody('VALIDATION_ERROR', error.message));
    }
    request.log.error(error);
    return reply
      .code(500)
      .send(errorBody('INTERNAL_ERROR', 'Erreur interne, réessayez plus tard.'));
  });
  app.setNotFoundHandler((_request, reply) => {
    reply.code(404).send(errorBody('NOT_FOUND', 'Introuvable.'));
  });

  void app.register(cors, { origin: config.corsOrigin });
  void app.register(jwt, { secret: config.jwtSecret });
  // 300 requêtes par minute et par utilisateur connecté, sinon par adresse IP (spécification).
  void app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    keyGenerator: (request) => {
      try {
        return `user:${readAccessToken(app, request.headers.authorization).sub}`;
      } catch {
        return `ip:${request.ip}`;
      }
    },
  });
  void app.register(accessControl, { prisma });

  void app.register(healthRoutes, {
    pingDatabase:
      pingDatabase ??
      (async () => {
        await prisma.$queryRaw`SELECT 1`;
      }),
  });
  void app.register(authRoutes, { prisma });
  void app.register(meRoutes, { prisma });
  void app.register(emailChangeRoutes, { prisma, mailer });
  void app.register(companyRoutes, { prisma, storage });
  void app.register(memberRoutes, { prisma });
  void app.register(invitationRoutes, { prisma, mailer });
  void app.register(onboardingRoutes, { prisma });
  void app.register(passwordRoutes, { prisma, mailer });
  void app.register(siteRoutes, { prisma, mailer, storage });
  void app.register(publicRoutes, { prisma, mailer, storage });
  void app.register(tenantRoutes, { prisma });
  void app.register(applicationRoutes, { prisma, mailer });
  void app.register(candidateDocumentRoutes, { prisma, storage, mailer });
  void app.register(tenantPortalRoutes, { prisma, storage, mailer });
  void app.register(emailRoutes, { prisma, mailer, storage });
  void app.register(visitRoutes, { prisma, mailer });
  void app.register(leaseRoutes, { prisma });
  void app.register(paymentRoutes, { prisma, storage, mailer });
  void app.register(documentRoutes, { prisma, storage });
  void app.register(dashboardRoutes, { prisma });

  return app;
}
