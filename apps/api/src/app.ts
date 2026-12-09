import cors from '@fastify/cors';
import type { HealthResponse } from '@loumybox/shared';
import Fastify from 'fastify';
import { config } from './config.ts';

export type DatabasePing = () => Promise<void>;

/** Construit l'application Fastify. La base est injectée pour pouvoir tester sans PostgreSQL. */
export function buildApp({ pingDatabase }: { pingDatabase: DatabasePing }) {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  void app.register(cors, { origin: config.corsOrigin });

  app.get('/health', async (_request, reply): Promise<HealthResponse> => {
    try {
      await pingDatabase();
      return { status: 'ok', database: 'up' };
    } catch (error) {
      app.log.error(error, 'base de données injoignable');
      reply.code(503);
      return { status: 'degraded', database: 'down' };
    }
  });

  return app;
}
