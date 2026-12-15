import { applicationCreateSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { applicationExpiresAt } from '../applications/lifecycle.ts';
import { config } from '../config.ts';
import { askedDocuments } from '../applications/documents.ts';
import { parisToday } from '../dates.ts';
import { applicationReceivedEmail } from '../emails/applications.ts';
import type { Mailer } from '../emails/mailer.ts';
import type { FileStorage } from '../files/storage.ts';
import { publicPhotoUrl, siteAccess } from '../sites/presentation.ts';
import { AppError, notFound, parse, unauthorized } from '../errors.ts';

type SlugParams = { publicSlug: string };

const unitNotAvailable = () =>
  new AppError(
    409,
    'UNIT_NOT_AVAILABLE',
    "Ce box n'est plus disponible. Choisissez un autre box libre.",
  );

export const publicRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
  storage: FileStorage;
}> = async (app, { prisma, mailer, storage }) => {
  /** Seuls les sites publiés ont une page publique ; les autres répondent 404. */
  async function findPublicSite(publicSlug: string) {
    const site = await prisma.site.findFirst({
      where: { publicSlug, isPublic: true },
      select: {
        id: true,
        companyId: true,
        name: true,
        address: true,
        description: true,
        rentalMode: true,
        publicSlug: true,
        photoKey: true,
        accessDays: true,
        accessOpensAt: true,
        accessClosesAt: true,
        amenities: true,
        company: { select: { name: true } },
      },
    });
    if (!site) throw notFound('Site introuvable.');
    return site;
  }

  /** Sites publiés : accueil et plan du site (`sitemap.xml`) de loumybox.fr. */
  app.get('/public/sites', { config: { access: 'public' } }, async () => {
    const sites = await prisma.site.findMany({
      where: { isPublic: true },
      select: { publicSlug: true, name: true, address: true, updatedAt: true },
      orderBy: { name: 'asc' },
    });
    return { items: sites, nextCursor: null };
  });

  app.get('/public/sites/:publicSlug', { config: { access: 'public' } }, async (request) => {
    const site = await findPublicSite((request.params as SlugParams).publicSlug);
    return {
      name: site.name,
      address: site.address,
      description: site.description,
      rentalMode: site.rentalMode,
      publicSlug: site.publicSlug,
      companyName: site.company.name,
      documents: await askedDocuments(prisma, site.id),
      // « Demander une visite » n'apparaît que si le site propose des visites.
      visits: Boolean(
        (
          await prisma.siteVisitSettings.findUnique({
            where: { siteId: site.id },
            select: { isEnabled: true },
          })
        )?.isEnabled,
      ),
      photoUrl: publicPhotoUrl(site.publicSlug, site.photoKey),
      access: siteAccess(site),
      amenities: site.amenities,
    };
  });

  /** Photo du site publié (W19) ; gardée en cache par les navigateurs, l'adresse change avec elle. */
  app.get(
    '/public/sites/:publicSlug/photo',
    { config: { access: 'public' } },
    async (request, reply) => {
      const site = await findPublicSite((request.params as SlugParams).publicSlug);
      if (!site.photoKey) throw notFound('Ce site n’a pas de photo.');
      return reply
        .header('content-type', 'image/jpeg')
        .header('cache-control', 'public, max-age=86400')
        .header('x-content-type-options', 'nosniff')
        .send(await storage.get(site.photoKey));
    },
  );

  /** Box libres seulement ; jamais le locataire ni le code d'accès. */
  app.get('/public/sites/:publicSlug/units', { config: { access: 'public' } }, async (request) => {
    const site = await findPublicSite((request.params as SlugParams).publicSlug);
    const units = await prisma.unit.findMany({
      where: { siteId: site.id, status: 'FREE' },
      select: {
        id: true,
        reference: true,
        type: true,
        areaM2: true,
        monthlyRentCents: true,
        depositCents: true,
        planX: true,
        planY: true,
      },
      orderBy: { reference: 'asc' },
    });
    return {
      items: units.map((u) => ({ ...u, areaM2: u.areaM2 === null ? null : Number(u.areaM2) })),
      nextCursor: null,
    };
  });

  /**
   * Demande de réservation (ou location directe, selon le site) par un compte connecté.
   * Crée ou complète la fiche locataire de la société et passe le box en attente.
   */
  app.post(
    '/public/sites/:publicSlug/applications',
    { config: { access: 'user', rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const site = await findPublicSite((request.params as SlugParams).publicSlug);
      const { unitId, message, desiredStartDate, usage, ...contact } = parse(
        applicationCreateSchema,
        request.body,
      );
      const startDate = desiredStartDate ? new Date(`${desiredStartDate}T00:00:00.000Z`) : null;
      if (startDate && startDate < parisToday()) {
        throw new AppError(400, 'VALIDATION_ERROR', "La date d'entrée ne peut pas être passée.", [
          { path: 'desiredStartDate', message: "La date d'entrée ne peut pas être passée." },
        ]);
      }
      const user = await prisma.user.findUnique({
        where: { id: request.userId },
        select: { id: true, email: true },
      });
      if (!user) throw unauthorized();
      const unit = await prisma.unit.findFirst({
        where: { id: unitId, siteId: site.id },
        select: { id: true, reference: true },
      });
      if (!unit) throw notFound('Box introuvable.');

      const application = await prisma.$transaction(async (tx) => {
        // Le box passe de libre à en attente, ou rien : deux demandes simultanées ne passent pas.
        const { count } = await tx.unit.updateMany({
          where: { id: unit.id, status: 'FREE' },
          data: { status: 'PENDING' },
        });
        if (count === 0) throw unitNotAvailable();

        const existing = await tx.tenant.findUnique({
          where: { companyId_email: { companyId: site.companyId, email: user.email } },
          select: { id: true, userId: true },
        });
        if (existing?.userId && existing.userId !== user.id) {
          throw new AppError(
            409,
            'TENANT_EMAIL_TAKEN',
            'Une fiche locataire de cette société utilise déjà votre adresse email. Contactez le propriétaire.',
          );
        }
        const tenant = existing
          ? await tx.tenant.update({
              where: { id: existing.id },
              data: { ...contact, userId: user.id },
              select: { id: true },
            })
          : await tx.tenant.create({
              data: { ...contact, email: user.email, userId: user.id, companyId: site.companyId },
              select: { id: true },
            });
        const createdAt = new Date();
        return tx.application.create({
          data: {
            createdAt,
            expiresAt: applicationExpiresAt(createdAt),
            unitId: unit.id,
            tenantId: tenant.id,
            mode: site.rentalMode,
            message: message ?? null,
            desiredStartDate: startDate,
            usage: usage || null,
          },
          select: { id: true, status: true, mode: true, createdAt: true, expiresAt: true },
        });
      });

      const { expiresAt } = application;
      const deciders = await prisma.membership.findMany({
        where: { companyId: site.companyId, role: { in: ['OWNER', 'MANAGER'] } },
        select: { user: { select: { email: true } } },
      });
      const candidateName = `${contact.firstName} ${contact.lastName}`;
      // Un email non parti ne doit pas annuler la demande : elle reste visible dans l'app.
      await Promise.all(
        deciders.map(({ user: decider }) =>
          mailer
            .send(
              applicationReceivedEmail({
                to: decider.email,
                unitReference: unit.reference,
                siteName: site.name,
                candidateName,
                expiresAt,
                // Page « Demandes » du site web, la demande ouverte.
                link: `${config.appUrl}/gestion/${site.companyId}/demandes?demande=${application.id}`,
              }),
            )
            .catch((error: unknown) =>
              request.log.error({ err: error }, 'email de demande non envoyé'),
            ),
        ),
      );

      reply.code(201);
      return {
        ...application,
        desiredStartDate: desiredStartDate ?? null,
        usage: usage || null,
        expiresAt,
        unit: { id: unit.id, reference: unit.reference },
        site: { name: site.name, publicSlug: site.publicSlug },
      };
    },
  );
};
