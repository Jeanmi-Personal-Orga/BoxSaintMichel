import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

export const companyRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  /** Détail d'une société. L'IBAN (chiffré) n'est pas renvoyé : il arrive avec A2 et A6. */
  app.get(
    '/companies/:companyId',
    { config: { access: ['OWNER', 'MANAGER', 'PARTNER'] } },
    async (request) => {
      const company = await prisma.company.findUniqueOrThrow({
        where: { id: request.membership.companyId },
        select: {
          id: true,
          name: true,
          legalForm: true,
          siret: true,
          address: true,
          inboundEmail: true,
        },
      });
      return { ...company, role: request.membership.role };
    },
  );
};
