import type { HealthResponse } from '@loumybox/shared';
import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync<{ pingDatabase: () => Promise<void> }> = async (
  app,
  { pingDatabase },
) => {
  app.get(
    '/health',
    { config: { access: 'public' } },
    async (_request, reply): Promise<HealthResponse> => {
      try {
        await pingDatabase();
        return { status: 'ok', database: 'up' };
      } catch (error) {
        app.log.error(error, 'base de données injoignable');
        reply.code(503);
        return { status: 'degraded', database: 'down' };
      }
    },
  );
};
