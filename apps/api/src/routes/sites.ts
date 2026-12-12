import {
  DOCUMENT_MAX_BYTES,
  siteCreateSchema,
  siteUpdateSchema,
  type UnitStatus,
  unitCreateSchema,
  unitUpdateSchema,
} from '@loumybox/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { decrypt, encrypt } from '../crypto.ts';
import type { Mailer } from '../emails/mailer.ts';
import { sendAccessCodeIfDue } from '../leases/access-code.ts';
import { AppError, isUniqueViolation, notFound, parse } from '../errors.ts';
import { visibleTo } from '../files/documents.ts';
import { type FileStorage, newFileKey } from '../files/storage.ts';
import { purgeLeases } from '../leases/purge.ts';
import { CSV_TYPES, readUnitsFile, XLSX_TYPE } from '../sites/import.ts';
import { processSitePhoto } from '../sites/presentation.ts';
import { uniqueSlug } from '../sites/slug.ts';

const READ = ['OWNER', 'MANAGER', 'PARTNER'] as const;
const WRITE = ['OWNER', 'MANAGER'] as const;

/** `?dryRun=1` (ou `true`) : aperçu de l'import. */
const isDryRun = (query: unknown) => {
  const value = (query as { dryRun?: string } | undefined)?.dryRun;
  return value === '1' || value === 'true';
};

type SiteParams = { companyId: string; siteId: string };
type UnitParams = { companyId: string; unitId: string };

const unitSelect = {
  id: true,
  siteId: true,
  reference: true,
  type: true,
  areaM2: true,
  monthlyRentCents: true,
  depositCents: true,
  status: true,
  planX: true,
  planY: true,
  accessCodeEncrypted: true,
} satisfies Prisma.UnitSelect;

/** Le code d'accès chiffré ne sort jamais : seulement « en a-t-il un ». Surface en nombre. */
function toUnit({
  accessCodeEncrypted,
  areaM2,
  ...unit
}: Prisma.UnitGetPayload<{ select: typeof unitSelect }>) {
  return {
    ...unit,
    areaM2: areaM2 === null ? null : Number(areaM2),
    hasAccessCode: accessCodeEncrypted !== null,
  };
}

const leaseSummary = {
  id: true,
  status: true,
  startDate: true,
  endDate: true,
  monthlyRentCents: true,
  paymentReference: true,
  tenant: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.LeaseSelect;

const referenceTaken = (reference: string) =>
  new AppError(409, 'UNIT_REFERENCE_TAKEN', `Le box ${reference} existe déjà sur ce site.`);

/** Nombre de box par statut, pour une liste de sites. */
async function unitCounts(prisma: PrismaClient, siteIds: string[]) {
  const groups = await prisma.unit.groupBy({
    by: ['siteId', 'status'],
    where: { siteId: { in: siteIds } },
    _count: true,
  });
  const counts = new Map<string, Record<UnitStatus | 'total', number>>();
  for (const id of siteIds) counts.set(id, { FREE: 0, PENDING: 0, OCCUPIED: 0, total: 0 });
  for (const g of groups) {
    const c = counts.get(g.siteId)!;
    c[g.status] = g._count;
    c.total += g._count;
  }
  return counts;
}

export const siteRoutes: FastifyPluginAsync<{
  prisma: PrismaClient;
  mailer: Mailer;
  storage: FileStorage;
}> = async (app, { prisma, mailer, storage }) => {
  // La photo du site arrive telle quelle (JPEG, PNG ou WebP), 10 Mo au plus.
  app.addContentTypeParser(
    ['image/jpeg', 'image/png', 'image/webp'],
    { parseAs: 'buffer', bodyLimit: DOCUMENT_MAX_BYTES },
    (_request, body, done) => done(null, body),
  );
  // L'import reçoit le fichier tel quel (Excel .xlsx ou CSV), 2 Mo au plus.
  app.addContentTypeParser(
    [XLSX_TYPE, ...CSV_TYPES],
    { parseAs: 'buffer', bodyLimit: 2 * 1024 * 1024 },
    (_request, body, done) => done(null, body),
  );

  async function findSite(companyId: string, siteId: string) {
    const site = await prisma.site.findFirst({ where: { id: siteId, companyId } });
    if (!site) throw notFound('Site introuvable.');
    return site;
  }

  async function findUnit(companyId: string, unitId: string) {
    const unit = await prisma.unit.findFirst({
      where: { id: unitId, site: { companyId } },
      select: unitSelect,
    });
    if (!unit) throw notFound('Box introuvable.');
    return unit;
  }

  // ─── Sites ─────────────────────────────────────────────────────────────────

  app.get('/companies/:companyId/sites', { config: { access: READ } }, async (request) => {
    const sites = await prisma.site.findMany({
      where: { companyId: request.membership.companyId },
      orderBy: { name: 'asc' },
    });
    const counts = await unitCounts(
      prisma,
      sites.map((s) => s.id),
    );
    return { items: sites.map((s) => ({ ...s, unitCounts: counts.get(s.id) })), nextCursor: null };
  });

  app.post('/companies/:companyId/sites', { config: { access: WRITE } }, async (request, reply) => {
    const input = parse(siteCreateSchema, request.body);
    const publicSlug = await uniqueSlug(input.name, async (slug) =>
      Boolean(await prisma.site.findUnique({ where: { publicSlug: slug }, select: { id: true } })),
    );
    const site = await prisma.site.create({
      data: { ...input, publicSlug, companyId: request.membership.companyId },
    });
    reply.code(201);
    return { ...site, unitCounts: { FREE: 0, PENDING: 0, OCCUPIED: 0, total: 0 } };
  });

  app.get('/companies/:companyId/sites/:siteId', { config: { access: READ } }, async (request) => {
    const { siteId } = request.params as SiteParams;
    const site = await findSite(request.membership.companyId, siteId);
    return { ...site, unitCounts: (await unitCounts(prisma, [site.id])).get(site.id) };
  });

  app.patch(
    '/companies/:companyId/sites/:siteId',
    { config: { access: WRITE } },
    async (request) => {
      const { siteId } = request.params as SiteParams;
      const input = parse(siteUpdateSchema, request.body);
      await findSite(request.membership.companyId, siteId);
      // L'adresse publique ne change pas avec le nom : les liens déjà partagés restent valables.
      const site = await prisma.site.update({ where: { id: siteId }, data: input });
      return { ...site, unitCounts: (await unitCounts(prisma, [site.id])).get(site.id) };
    },
  );

  // ─── Photo du site (W19) ───────────────────────────────────────────────────

  /** Remplace la photo : réencodée en JPEG, sans métadonnées ; l'ancienne est effacée. */
  app.put(
    '/companies/:companyId/sites/:siteId/photo',
    { config: { access: WRITE } },
    async (request) => {
      const { siteId } = request.params as SiteParams;
      const site = await findSite(request.membership.companyId, siteId);
      if (!Buffer.isBuffer(request.body)) {
        throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envoyez une photo (JPEG, PNG ou WebP).');
      }
      const photo = await processSitePhoto(request.body);
      const photoKey = newFileKey();
      await storage.put(photoKey, photo);
      let updated;
      try {
        updated = await prisma.site.update({ where: { id: siteId }, data: { photoKey } });
      } catch (error) {
        await storage.delete(photoKey);
        throw error;
      }
      if (site.photoKey) await storage.delete(site.photoKey).catch(() => undefined);
      return { ...updated, unitCounts: (await unitCounts(prisma, [siteId])).get(siteId) };
    },
  );

  app.delete(
    '/companies/:companyId/sites/:siteId/photo',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { siteId } = request.params as SiteParams;
      const site = await findSite(request.membership.companyId, siteId);
      if (site.photoKey) {
        await prisma.site.update({ where: { id: siteId }, data: { photoKey: null } });
        await storage.delete(site.photoKey).catch(() => undefined);
      }
      reply.code(204);
    },
  );

  app.get(
    '/companies/:companyId/sites/:siteId/photo',
    { config: { access: READ } },
    async (request, reply) => {
      const { siteId } = request.params as SiteParams;
      const site = await findSite(request.membership.companyId, siteId);
      if (!site.photoKey) throw notFound('Ce site n’a pas de photo.');
      return reply
        .header('content-type', 'image/jpeg')
        .header('cache-control', 'private, max-age=300')
        .header('x-content-type-options', 'nosniff')
        .send(await storage.get(site.photoKey));
    },
  );

  app.delete(
    '/companies/:companyId/sites/:siteId',
    { config: { access: ['OWNER'] } },
    async (request, reply) => {
      const { siteId } = request.params as SiteParams;
      await findSite(request.membership.companyId, siteId);
      const leaseInSite = { unit: { siteId } };
      await prisma.$transaction(async (tx) => {
        const active = await tx.lease.count({ where: { ...leaseInSite, status: 'ACTIVE' } });
        if (active > 0) {
          throw new AppError(
            409,
            'SITE_HAS_ACTIVE_LEASES',
            `Ce site a encore ${active} bail${active > 1 ? 'x' : ''} actif${active > 1 ? 's' : ''}. Terminez-les avant de le supprimer.`,
          );
        }
        await purgeLeases(tx, leaseInSite);
        await tx.site.delete({ where: { id: siteId } });
      });
      reply.code(204);
    },
  );

  // ─── Box d'un site ─────────────────────────────────────────────────────────

  app.get(
    '/companies/:companyId/sites/:siteId/units',
    { config: { access: READ } },
    async (request) => {
      const { siteId } = request.params as SiteParams;
      await findSite(request.membership.companyId, siteId);
      const units = await prisma.unit.findMany({
        where: { siteId },
        select: unitSelect,
        orderBy: { reference: 'asc' },
      });
      return { items: units.map(toUnit), nextCursor: null };
    },
  );

  app.post(
    '/companies/:companyId/sites/:siteId/units',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { siteId } = request.params as SiteParams;
      const input = parse(unitCreateSchema, request.body);
      await findSite(request.membership.companyId, siteId);
      try {
        const unit = await prisma.unit.create({ data: { ...input, siteId }, select: unitSelect });
        reply.code(201);
        return toUnit(unit);
      } catch (error) {
        if (isUniqueViolation(error)) throw referenceTaken(input.reference);
        throw error;
      }
    },
  );

  /**
   * Import Excel ou CSV. Les lignes valides sont créées ; les autres sont renvoyées avec leur
   * numéro de ligne et la raison, pour être corrigées et réimportées.
   */
  app.post(
    '/companies/:companyId/sites/:siteId/units/import',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { siteId } = request.params as SiteParams;
      await findSite(request.membership.companyId, siteId);
      const contentType = (request.headers['content-type'] ?? '').split(';')[0]!.trim();
      if (!Buffer.isBuffer(request.body) || ![XLSX_TYPE, ...CSV_TYPES].includes(contentType)) {
        throw new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Envoyez un fichier Excel (.xlsx) ou CSV.',
        );
      }
      const { rows, errors, columns } = await readUnitsFile(request.body, contentType);

      const existing = new Set(
        (await prisma.unit.findMany({ where: { siteId }, select: { reference: true } })).map((u) =>
          u.reference.toLowerCase(),
        ),
      );
      const toCreate = rows.filter((r) => {
        if (!existing.has(r.unit.reference.toLowerCase())) return true;
        errors.push({
          line: r.line,
          reference: r.unit.reference,
          message: `Le box ${r.unit.reference} existe déjà sur ce site.`,
        });
        return false;
      });

      // Aperçu : ce qui serait créé et ce qui serait ignoré, sans rien écrire.
      if (isDryRun(request.query)) {
        errors.sort((a, b) => a.line - b.line);
        return {
          columns,
          units: toCreate.map(({ line, unit }) => ({
            line,
            reference: unit.reference,
            areaM2: unit.areaM2 ?? null,
            monthlyRentCents: unit.monthlyRentCents,
            depositCents: unit.depositCents ?? 0,
          })),
          errors,
        };
      }

      let created: ReturnType<typeof toUnit>[];
      try {
        created = (
          await prisma.$transaction(
            toCreate.map((r) =>
              prisma.unit.create({ data: { ...r.unit, siteId }, select: unitSelect }),
            ),
          )
        ).map(toUnit);
      } catch (error) {
        // Box créé entre-temps (autre import ou saisie) : rien n'est créé, on peut relancer.
        if (isUniqueViolation(error)) {
          throw new AppError(
            409,
            'UNIT_REFERENCE_TAKEN',
            "Des box ont été ajoutés pendant l'import. Relancez-le : les box déjà créés seront signalés.",
          );
        }
        throw error;
      }
      errors.sort((a, b) => a.line - b.line);
      reply.code(created.length > 0 ? 201 : 200);
      return { created, errors };
    },
  );

  // ─── Fiche d'un box ────────────────────────────────────────────────────────

  app.get('/companies/:companyId/units/:unitId', { config: { access: READ } }, async (request) => {
    const { unitId } = request.params as UnitParams;
    const unit = toUnit(await findUnit(request.membership.companyId, unitId));
    const [site, leases, documents] = await Promise.all([
      prisma.site.findUniqueOrThrow({
        where: { id: unit.siteId },
        select: { id: true, name: true },
      }),
      prisma.lease.findMany({
        where: { unitId },
        select: leaseSummary,
        orderBy: { startDate: 'desc' },
      }),
      prisma.document.findMany({
        // Pièces personnelles et pièces des candidats : propriétaire et gestionnaire seulement,
        // comme la liste des documents (A6).
        where: { unitId, ...visibleTo(request.membership.role) },
        select: { id: true, type: true, mimeType: true, sizeBytes: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      ...unit,
      site,
      currentLease: leases.find((l) => l.status !== 'ENDED') ?? null,
      pastLeases: leases.filter((l) => l.status === 'ENDED'),
      documents,
    };
  });

  app.patch(
    '/companies/:companyId/units/:unitId',
    { config: { access: WRITE } },
    async (request) => {
      const { unitId } = request.params as UnitParams;
      const { accessCode, ...input } = parse(unitUpdateSchema, request.body);
      const current = await findUnit(request.membership.companyId, unitId);
      try {
        const unit = await prisma.unit.update({
          where: { id: current.id },
          data: {
            ...input,
            ...(accessCode === undefined
              ? {}
              : { accessCodeEncrypted: accessCode === null ? null : encrypt(accessCode) }),
          },
          select: unitSelect,
        });
        const previous = current.accessCodeEncrypted && decrypt(current.accessCodeEncrypted);
        if (accessCode && accessCode !== previous) {
          // Nouveau code : le locataire du bail en cours le reçoit, s'il a déjà payé (W14).
          // Le code est enregistré : un échec de l'email ne l'annule pas.
          const lease = await prisma.lease.findFirst({
            where: { unitId: current.id, status: 'ACTIVE' },
            select: { id: true },
          });
          if (lease) {
            const log = (error: unknown) =>
              request.log.error({ err: error, leaseId: lease.id }, "code d'accès non envoyé");
            await sendAccessCodeIfDue(prisma, mailer, lease.id, {
              codeChanged: true,
              onFilingError: log,
            }).catch(log);
          }
        }
        return toUnit(unit);
      } catch (error) {
        if (isUniqueViolation(error)) throw referenceTaken(input.reference ?? current.reference);
        throw error;
      }
    },
  );

  app.delete(
    '/companies/:companyId/units/:unitId',
    { config: { access: WRITE } },
    async (request, reply) => {
      const { unitId } = request.params as UnitParams;
      const unit = await findUnit(request.membership.companyId, unitId);
      const leases = await prisma.lease.count({ where: { unitId } });
      if (leases > 0) {
        throw new AppError(
          409,
          'UNIT_HAS_LEASES',
          `Le box ${unit.reference} a un historique de baux : il ne peut pas être supprimé.`,
        );
      }
      await prisma.unit.delete({ where: { id: unitId } });
      reply.code(204);
    },
  );

  /** Code d'accès en clair, pour le propriétaire et le gestionnaire ; chaque lecture est tracée. */
  app.get(
    '/companies/:companyId/units/:unitId/access-code',
    { config: { access: WRITE } },
    async (request) => {
      const { unitId } = request.params as UnitParams;
      const unit = await findUnit(request.membership.companyId, unitId);
      if (!unit.accessCodeEncrypted) throw notFound("Ce box n'a pas de code d'accès.");
      await prisma.auditLog.create({
        data: {
          userId: request.userId,
          companyId: request.membership.companyId,
          action: 'UNIT_ACCESS_CODE_VIEWED',
          entityType: 'Unit',
          entityId: unit.id,
        },
      });
      return { accessCode: decrypt(unit.accessCodeEncrypted) };
    },
  );
};
