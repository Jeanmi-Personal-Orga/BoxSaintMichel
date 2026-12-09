import { memberUpdateSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { notFound, parse } from '../errors.ts';
import { assertKeepsAnOwner } from './owners.ts';

const memberSelect = {
  id: true,
  role: true,
  createdAt: true,
  user: { select: { id: true, email: true, firstName: true, lastName: true } },
} as const;

type MemberParams = { companyId: string; membershipId: string };

export const memberRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  app.get(
    '/companies/:companyId/members',
    { config: { access: ['OWNER', 'MANAGER', 'PARTNER'] } },
    async (request) => ({
      items: await prisma.membership.findMany({
        where: { companyId: request.membership.companyId },
        select: memberSelect,
        orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      }),
      nextCursor: null,
    }),
  );

  app.patch(
    '/companies/:companyId/members/:membershipId',
    { config: { access: ['OWNER'] } },
    async (request) => {
      const { role } = parse(memberUpdateSchema, request.body);
      const { companyId, membershipId } = request.params as MemberParams;
      return prisma.$transaction(async (tx) => {
        const member = await tx.membership.findFirst({ where: { id: membershipId, companyId } });
        if (!member) throw notFound('Membre introuvable.');
        if (member.role === 'OWNER' && role !== 'OWNER') {
          await assertKeepsAnOwner(tx, companyId, member.id);
        }
        return tx.membership.update({
          where: { id: member.id },
          data: { role },
          select: memberSelect,
        });
      });
    },
  );

  app.delete(
    '/companies/:companyId/members/:membershipId',
    { config: { access: ['OWNER'] } },
    async (request, reply) => {
      const { companyId, membershipId } = request.params as MemberParams;
      await prisma.$transaction(async (tx) => {
        const member = await tx.membership.findFirst({ where: { id: membershipId, companyId } });
        if (!member) throw notFound('Membre introuvable.');
        if (member.role === 'OWNER') await assertKeepsAnOwner(tx, companyId, member.id);
        await tx.membership.delete({ where: { id: member.id } });
      });
      reply.code(204);
    },
  );
};
