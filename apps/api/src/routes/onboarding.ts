import type { Onboarding } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { onboardingStep } from '../onboarding/step.ts';

/**
 * Prise en main d'une société (W7) : où en est le propriétaire, et la fin du parcours.
 * Réservé au propriétaire : la dernière étape invite des membres, ce que lui seul peut faire.
 */
export const onboardingRoutes: FastifyPluginAsync<{ prisma: PrismaClient }> = async (
  app,
  { prisma },
) => {
  async function state(companyId: string): Promise<Onboarding> {
    const [company, site, sites, unitCount, invitations] = await Promise.all([
      prisma.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { id: true, name: true, legalForm: true, siret: true, onboardedAt: true },
      }),
      prisma.site.findFirst({
        where: { companyId },
        select: { id: true, name: true, address: true, rentalMode: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.site.count({ where: { companyId } }),
      prisma.unit.count({ where: { site: { companyId } } }),
      prisma.invitation.findMany({
        where: { companyId, acceptedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, email: true, role: true, expiresAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const { onboardedAt, ...rest } = company;
    return {
      step: onboardingStep({ sites, units: unitCount, onboardedAt }),
      completedAt: onboardedAt?.toISOString() ?? null,
      company: rest,
      site,
      unitCount,
      invitations: invitations.map((i) => ({ ...i, expiresAt: i.expiresAt.toISOString() })),
    };
  }

  app.get('/companies/:companyId/onboarding', { config: { access: ['OWNER'] } }, (request) =>
    state(request.membership.companyId),
  );

  /** Termine la prise en main (bouton « Terminer » ou « Passer cette étape »). Sans effet si déjà faite. */
  app.post(
    '/companies/:companyId/onboarding/complete',
    { config: { access: ['OWNER'] } },
    async (request) => {
      const { companyId } = request.membership;
      await prisma.company.updateMany({
        where: { id: companyId, onboardedAt: null },
        data: { onboardedAt: new Date() },
      });
      return state(companyId);
    },
  );
};
