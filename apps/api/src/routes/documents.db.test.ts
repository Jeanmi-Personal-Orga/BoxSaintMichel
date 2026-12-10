import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { decryptBuffer } from '../crypto.ts';
import { purgeExpiredDocuments } from '../files/documents.ts';
import { createDiskStorage, newFileKey } from '../files/storage.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('documents');
let root = '';
let app: ReturnType<typeof buildApp>;
let storage: ReturnType<typeof createDiskStorage>;

type Who = 'OWNER' | 'MANAGER' | 'PARTNER' | 'TENANT' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let otherSiteId = '';
let unitId = '';
let tenantId = '';
let leaseId = '';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);

const base = () => `/companies/${companyId}/documents`;
const auth = (who: Who) => ({ authorization: `Bearer ${tokens[who]}` });

function upload(
  query: Record<string, string>,
  body: Buffer,
  who: Who = 'OWNER',
  type = 'application/pdf',
) {
  return app.inject({
    method: 'POST',
    url: `${base()}?${new URLSearchParams(query)}`,
    payload: body,
    headers: { ...auth(who), 'content-type': type },
  });
}
async function uploaded(query: Record<string, string>, body = PDF, type = 'application/pdf') {
  const res = await upload(query, body, 'OWNER', type);
  expect(res.statusCode, res.body).toBe(201);
  return res.json<{
    id: string;
    siteId: string | null;
    unitId: string | null;
    tenantId: string | null;
  }>();
}
const list = (who: Who, query = '') =>
  app.inject({ method: 'GET', url: `${base()}${query}`, headers: auth(who) });
/** Éléments d'une liste de documents (format `{ items, nextCursor }`). */
const items = async <T>(res: ReturnType<typeof list>) => (await res).json<{ items: T[] }>().items;
const download = (id: string, who: Who = 'OWNER') =>
  app.inject({ method: 'GET', url: `${base()}/${id}/file`, headers: auth(who) });
const fileOf = async (id: string) => {
  const { fileKey } = await prisma.document.findUniqueOrThrow({ where: { id } });
  return readFile(join(root, fileKey));
};

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-docs-'));
  storage = createDiskStorage(root);
  app = buildApp({ prisma, storage });
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const [site, otherSite] = await Promise.all(
    ['a', 'b'].map((s) =>
      prisma.site.create({
        data: {
          companyId,
          name: `Site ${s}`,
          address: '1 rue du Test',
          publicSlug: `docs-${s}-${run}`,
        },
      }),
    ),
  );
  siteId = site!.id;
  otherSiteId = otherSite!.id;
  const unit = await prisma.unit.create({
    data: { siteId, reference: 'D1', monthlyRentCents: 6500 },
  });
  unitId = unit.id;
  const tenant = await prisma.tenant.findFirstOrThrow({ where: { companyId } });
  tenantId = tenant.id;
  const lease = await prisma.lease.create({
    data: {
      unitId,
      tenantId,
      startDate: new Date('2026-12-01'),
      monthlyRentCents: 6500,
      depositCents: 0,
      paymentReference: `DOC-${run}`.slice(0, 20),
    },
  });
  leaseId = lease.id;
  await app.ready();
  for (const who of Object.keys(users) as Who[]) {
    tokens[who] = app.jwt.sign({ sub: users[who].id });
  }
});

afterAll(async () => {
  await deleteRun(prisma, run);
  await prisma.$disconnect();
  await app.close();
  await rm(root, { recursive: true, force: true });
});

describe('envoi', () => {
  it('rattache un document à un bail et en déduit le box, le site et le locataire', async () => {
    const doc = await uploaded({ type: 'LEASE', leaseId });
    expect(doc).toMatchObject({ siteId, unitId, tenantId, leaseId });
    const stored = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    expect(stored).toMatchObject({
      mimeType: 'application/pdf',
      sizeBytes: PDF.length,
      isEncrypted: false,
      companyId,
    });
    expect((await fileOf(doc.id)).equals(PDF)).toBe(true);
  });

  it("chiffre les pièces d'identité sur le disque", async () => {
    const doc = await uploaded({ type: 'ID_DOCUMENT', tenantId }, JPEG, 'image/jpeg');
    const onDisk = await fileOf(doc.id);
    expect(onDisk.equals(JPEG)).toBe(false);
    expect(onDisk.includes(JPEG.subarray(0, 32))).toBe(false);
    expect(decryptBuffer(onDisk).equals(JPEG)).toBe(true);
    const stored = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    expect(stored).toMatchObject({ isEncrypted: true, mimeType: 'image/jpeg' });
  });

  it('accepte un document de la société, sans rattachement', async () => {
    const doc = await uploaded({ type: 'OTHER' });
    expect(doc).toMatchObject({ siteId: null, unitId: null, tenantId: null });
  });

  it('lit le type réel du fichier, pas celui annoncé', async () => {
    const doc = await uploaded({ type: 'PHOTO', unitId }, JPEG, 'image/png');
    expect((await prisma.document.findUniqueOrThrow({ where: { id: doc.id } })).mimeType).toBe(
      'image/jpeg',
    );
    const fake = await upload({ type: 'OTHER' }, Buffer.from('<html><script>alert(1)</script>'));
    expect(fake.statusCode).toBe(415);
    expect(fake.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('refuse les formats non acceptés et le JSON', async () => {
    const zip = await upload(
      { type: 'OTHER' },
      Buffer.from('PK\x03\x04'),
      'OWNER',
      'application/zip',
    );
    expect(zip.statusCode).toBe(415);
    expect(zip.json().error).toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
    const json = await app.inject({
      method: 'POST',
      url: `${base()}?type=OTHER`,
      payload: { file: 'x' },
      headers: auth('OWNER'),
    });
    expect(json.statusCode).toBe(415);
  });

  it('refuse un fichier de plus de 10 Mo', async () => {
    const big = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await upload({ type: 'OTHER' }, big);
    expect(res.statusCode).toBe(413);
    expect(res.json().error.code).toBe('FILE_TOO_LARGE');
  });

  it('refuse les quittances, les RIB et un type inconnu', async () => {
    for (const type of ['RECEIPT', 'BANK_DETAILS', 'CONTRAT']) {
      const res = await upload({ type }, PDF);
      expect(res.statusCode, type).toBe(400);
    }
  });

  it('refuse un rattachement incohérent ou d’une autre société', async () => {
    const wrongSite = await upload({ type: 'PHOTO', unitId, siteId: otherSiteId }, PDF);
    expect(wrongSite.statusCode).toBe(400);
    const otherTenant = await prisma.tenant.create({
      data: {
        companyId,
        firstName: 'Autre',
        lastName: 'Locataire',
        email: `autre-${run}@example.test`,
      },
    });
    const wrongTenant = await upload({ type: 'LEASE', leaseId, tenantId: otherTenant.id }, PDF);
    expect(wrongTenant.statusCode).toBe(400);
    const foreign = await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } });
    const foreignTenant = await prisma.tenant.create({
      data: {
        companyId: foreign.id,
        firstName: 'X',
        lastName: 'Y',
        email: `x-${run}@example.test`,
      },
    });
    const res = await upload({ type: 'OTHER', tenantId: foreignTenant.id }, PDF);
    expect(res.statusCode).toBe(404);
    expect(await prisma.document.count({ where: { tenantId: foreignTenant.id } })).toBe(0);
  });

  it("n'écrit aucun fichier quand l'envoi est refusé", async () => {
    const before = await prisma.document.count({ where: { companyId } });
    const files = async () =>
      (await readdir(root, { recursive: true })).filter((f) => f.length > 3);
    const count = (await files()).length;
    expect(before).toBe(count);
  });

  it("réserve l'envoi au propriétaire et au gestionnaire", async () => {
    expect((await upload({ type: 'OTHER' }, PDF, 'MANAGER')).statusCode).toBe(201);
    expect((await upload({ type: 'OTHER' }, PDF, 'PARTNER')).statusCode).toBe(403);
    expect((await upload({ type: 'OTHER' }, PDF, 'TENANT')).statusCode).toBe(404);
    expect((await upload({ type: 'OTHER' }, PDF, 'OUTSIDER')).statusCode).toBe(404);
  });
});

describe('liste et téléchargement', () => {
  let idDocId = '';
  let candidateDocId = '';
  let leaseDocId = '';

  beforeAll(async () => {
    idDocId = (await uploaded({ type: 'ID_DOCUMENT', tenantId }, JPEG, 'image/jpeg')).id;
    leaseDocId = (await uploaded({ type: 'INVENTORY', leaseId })).id;
    // Pièce d'un candidat (déposée par le parcours candidat, V3) : écrite ici directement.
    const application = await prisma.application.create({
      data: { unitId, tenantId, mode: 'REQUEST' },
    });
    const key = newFileKey();
    await storage.put(key, PDF);
    candidateDocId = (
      await prisma.document.create({
        data: {
          companyId,
          applicationId: application.id,
          type: 'INSURANCE_CERTIFICATE',
          fileKey: key,
          mimeType: 'application/pdf',
          sizeBytes: PDF.length,
          reviewStatus: 'PENDING',
        },
      })
    ).id;
  });

  it("filtre par rattachement et par type, et cache à l'associé les pièces personnelles", async () => {
    const owner = await items<{ id: string; type: string }>(list('OWNER'));
    expect(owner.map((d) => d.id)).toEqual(
      expect.arrayContaining([idDocId, leaseDocId, candidateDocId]),
    );
    expect(owner[0]).not.toHaveProperty('fileKey');

    const partner = await items<{ id: string; type: string }>(list('PARTNER'));
    expect(partner.map((d) => d.id)).toContain(leaseDocId);
    expect(partner.some((d) => d.type === 'ID_DOCUMENT')).toBe(false);
    expect(partner.map((d) => d.id)).not.toContain(candidateDocId);

    const byLease = await items<{ leaseId: string }>(list('OWNER', `?leaseId=${leaseId}`));
    expect(byLease.length).toBeGreaterThan(0);
    expect(byLease.every((d) => d.leaseId === leaseId)).toBe(true);
    const bySite = await items<{ id: string }>(list('OWNER', `?siteId=${siteId}&type=INVENTORY`));
    expect(bySite.map((d) => d.id)).toEqual([leaseDocId]);
    expect((await list('OWNER', '?type=NOPE')).statusCode).toBe(400);
    expect((await list('TENANT')).statusCode).toBe(404);
  });

  it('renvoie le fichier déchiffré, avec des en-têtes qui empêchent son exécution', async () => {
    const res = await download(idDocId, 'MANAGER');
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.equals(JPEG)).toBe(true);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="id-document-[0-9a-f]{8}\.jpg"$/,
    );
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it("trace chaque téléchargement d'une pièce personnelle", async () => {
    const before = await prisma.auditLog.count({ where: { entityId: idDocId } });
    await download(idDocId);
    await download(leaseDocId);
    expect(
      await prisma.auditLog.count({ where: { entityId: idDocId, action: 'DOCUMENT_DOWNLOADED' } }),
    ).toBe(before + 1);
    expect(await prisma.auditLog.count({ where: { entityId: leaseDocId } })).toBe(0);
  });

  it("refuse à l'associé les pièces personnelles et celles des candidats", async () => {
    expect((await download(leaseDocId, 'PARTNER')).statusCode).toBe(200);
    expect((await download(idDocId, 'PARTNER')).statusCode).toBe(404);
    expect((await download(candidateDocId, 'PARTNER')).statusCode).toBe(404);
    expect((await download(candidateDocId, 'OWNER')).statusCode).toBe(200);
  });

  it("ne donne rien hors de la société, même avec l'identifiant", async () => {
    expect((await download(idDocId, 'OUTSIDER')).statusCode).toBe(404);
    expect((await download(idDocId, 'TENANT')).statusCode).toBe(404);
    const foreign = await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } });
    const res = await app.inject({
      method: 'GET',
      url: `/companies/${foreign.id}/documents/${idDocId}/file`,
      headers: auth('OUTSIDER'),
    });
    expect(res.statusCode).toBe(404);
  });
});

describe('suppression', () => {
  it('supprime le document et son fichier, et le trace', async () => {
    const doc = await uploaded({ type: 'ID_DOCUMENT', tenantId }, JPEG, 'image/jpeg');
    const { fileKey } = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    const partner = await app.inject({
      method: 'DELETE',
      url: `${base()}/${doc.id}`,
      headers: auth('PARTNER'),
    });
    expect(partner.statusCode).toBe(403);
    const res = await app.inject({
      method: 'DELETE',
      url: `${base()}/${doc.id}`,
      headers: auth('MANAGER'),
    });
    expect(res.statusCode).toBe(204);
    expect(await prisma.document.count({ where: { id: doc.id } })).toBe(0);
    await expect(readFile(join(root, fileKey))).rejects.toThrow();
    expect(
      await prisma.auditLog.count({ where: { entityId: doc.id, action: 'DOCUMENT_DELETED' } }),
    ).toBe(1);
    expect((await download(doc.id)).statusCode).toBe(404);
  });

  it('protège les quittances', async () => {
    const receipt = await prisma.document.create({
      data: {
        companyId,
        leaseId,
        type: 'RECEIPT',
        fileKey: newFileKey(),
        mimeType: 'application/pdf',
        sizeBytes: 1,
      },
    });
    const res = await app.inject({
      method: 'DELETE',
      url: `${base()}/${receipt.id}`,
      headers: auth('OWNER'),
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('DOCUMENT_PROTECTED');
  });

  it('nettoyage RGPD : supprime les documents dont la date est passée, sans toucher aux autres', async () => {
    const old = await uploaded({ type: 'ID_DOCUMENT', tenantId }, JPEG, 'image/jpeg');
    const later = await uploaded({ type: 'ID_DOCUMENT', tenantId }, JPEG, 'image/jpeg');
    const now = new Date();
    await prisma.document.update({
      where: { id: old.id },
      data: { deleteAfter: new Date(now.getTime() - 1000) },
    });
    await prisma.document.update({
      where: { id: later.id },
      data: { deleteAfter: new Date(now.getTime() + 86_400_000) },
    });
    const { fileKey } = await prisma.document.findUniqueOrThrow({ where: { id: old.id } });

    const result = await purgeExpiredDocuments(prisma, storage, now);
    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(await prisma.document.count({ where: { id: old.id } })).toBe(0);
    await expect(readFile(join(root, fileKey))).rejects.toThrow();
    expect(await prisma.document.count({ where: { id: later.id } })).toBe(1);
    // Relancée : rien de plus à faire.
    expect((await purgeExpiredDocuments(prisma, storage, now)).deleted).toBe(0);
  });

  it('nettoyage RGPD : termine une suppression dont le fichier est déjà parti', async () => {
    const doc = await uploaded({ type: 'OTHER' });
    const { fileKey } = await prisma.document.update({
      where: { id: doc.id },
      data: { deleteAfter: new Date(Date.now() - 1000) },
    });
    await storage.delete(fileKey);
    await purgeExpiredDocuments(prisma, storage);
    expect(await prisma.document.count({ where: { id: doc.id } })).toBe(0);
  });

  it('efface les fichiers de la société supprimée', async () => {
    const solo = runId('documents-solo');
    const { company, users } = await createCompanyWithRoles(prisma, solo);
    const token = app.jwt.sign({ sub: users.OWNER.id });
    const res = await app.inject({
      method: 'POST',
      url: `/companies/${company.id}/documents?type=OTHER`,
      payload: PDF,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/pdf' },
    });
    expect(res.statusCode).toBe(201);
    const { fileKey } = await prisma.document.findUniqueOrThrow({ where: { id: res.json().id } });
    const del = await app.inject({
      method: 'DELETE',
      url: `/companies/${company.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(del.statusCode).toBe(204);
    await expect(readFile(join(root, fileKey))).rejects.toThrow();
    await deleteRun(prisma, solo);
  });
});
