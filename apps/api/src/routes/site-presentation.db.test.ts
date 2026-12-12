import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PublicSite, TenantLease } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { photoVersion } from '../sites/presentation.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

// W19 : photo, horaires d'accès et équipements du site ; page publique et carte du code d'accès.

const prisma = new PrismaClient();
const run = runId('w19');
let root = '';
let app: ReturnType<typeof buildApp>;
type Who = 'OWNER' | 'MANAGER' | 'PARTNER' | 'TENANT' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let siteId = '';
let leaseId = '';
const slug = `w19-${run}`;

const req = (
  method: string,
  url: string,
  who: Who | null,
  payload?: object | Buffer,
  type?: string,
) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: {
      ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}),
      ...(type ? { 'content-type': type } : {}),
    },
  });
const site = () => `/companies/${companyId}/sites/${siteId}`;
const storedFiles = async () => {
  const entries = await readdir(root, { recursive: true });
  const files = await Promise.all(entries.map(async (e) => (await stat(join(root, e))).isFile()));
  return files.filter(Boolean).length;
};
/** Photo de téléphone : 3 000 × 2 000 px, avec des métadonnées (appareil, position). */
const phonePhoto = () =>
  sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#E8DCCB' } })
    .withExif({ IFD0: { Make: 'Téléphone', Model: 'Exemple' }, IFD3: { GPSLatitudeRef: 'N' } })
    .jpeg()
    .toBuffer();

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-w19-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer: createMemoryMailer() });
  await app.ready();
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  for (const who of ['OWNER', 'MANAGER', 'PARTNER', 'TENANT', 'OUTSIDER'] as const) {
    tokens[who] = app.jwt.sign({ sub: users[who].id }, { expiresIn: 600 });
  }
  siteId = (
    await prisma.site.create({
      data: {
        companyId,
        name: 'Box Saint-Michel',
        address: '3 avenue Saint-Michel',
        publicSlug: slug,
      },
    })
  ).id;
  const tenant = await prisma.tenant.findFirstOrThrow({
    where: { companyId, userId: users.TENANT.id },
  });
  leaseId = (
    await prisma.lease.create({
      data: {
        unit: { create: { siteId, reference: 'B18', monthlyRentCents: 6500 } },
        tenant: { connect: { id: tenant.id } },
        startDate: new Date('2026-03-01T00:00:00.000Z'),
        monthlyRentCents: 6500,
        depositCents: 6500,
        paymentReference: `LBX-B18-${run}`,
        status: 'ACTIVE',
      },
    })
  ).id;
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
  await rm(root, { recursive: true, force: true });
});

describe('W19 : horaires d’accès et équipements', () => {
  it('se règlent sur le site ; heures vérifiées, équipements dédoublonnés', async () => {
    const onlyOpen = await req('PATCH', site(), 'OWNER', {
      accessDays: 'EVERY_DAY',
      accessOpensAt: '07:00',
      accessClosesAt: null,
    });
    expect(onlyOpen.statusCode).toBe(400);
    expect(onlyOpen.json().error.details[0].path).toBe('accessClosesAt');
    const reversed = await req('PATCH', site(), 'OWNER', {
      accessOpensAt: '21:00',
      accessClosesAt: '07:00',
    });
    expect(reversed.json().error.details[0].message).toBe(
      'La fermeture doit venir après l’ouverture.',
    );
    const badHour = await req('PATCH', site(), 'OWNER', {
      accessOpensAt: '7h',
      accessClosesAt: '21:00',
    });
    expect(badHour.statusCode).toBe(400);
    const unknown = await req('PATCH', site(), 'OWNER', { amenities: ['PISCINE'] });
    expect(unknown.statusCode).toBe(400);
    expect((await req('PATCH', site(), 'PARTNER', { amenities: [] })).statusCode).toBe(403);

    const res = await req('PATCH', site(), 'MANAGER', {
      accessDays: 'EVERY_DAY',
      accessOpensAt: '07:00',
      accessClosesAt: '21:00',
      amenities: ['CODE_GATE', 'VIDEO_SURVEILLANCE', 'CODE_GATE'],
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      accessDays: 'EVERY_DAY',
      accessOpensAt: '07:00',
      accessClosesAt: '21:00',
      amenities: ['CODE_GATE', 'VIDEO_SURVEILLANCE'],
    });
  });

  it('la carte du code d’accès du locataire affiche les horaires', async () => {
    const lease = (await req('GET', `/tenant/leases/${leaseId}`, 'TENANT')).json<TenantLease>();
    expect(lease.unit.site.access).toEqual({
      days: 'EVERY_DAY',
      opensAt: '07:00',
      closesAt: '21:00',
    });
  });
});

describe('W19 : photo du site', () => {
  it('refuse un PDF, un faux JPEG, et l’associé', async () => {
    const pdf = await req(
      'PUT',
      `${site()}/photo`,
      'OWNER',
      Buffer.from('%PDF-1.7 ...'),
      'image/jpeg',
    );
    expect(pdf.statusCode).toBe(415);
    const fake = await req(
      'PUT',
      `${site()}/photo`,
      'OWNER',
      Buffer.from([0xff, 0xd8, 0xff, 0, 1]),
      'image/jpeg',
    );
    expect(fake.statusCode).toBe(415);
    const partner = await req(
      'PUT',
      `${site()}/photo`,
      'PARTNER',
      await phonePhoto(),
      'image/jpeg',
    );
    expect(partner.statusCode).toBe(403);
    expect(await storedFiles()).toBe(0);
  });

  it('réencode la photo : 1 920 px au plus, en JPEG, sans ses métadonnées', async () => {
    const res = await req('PUT', `${site()}/photo`, 'OWNER', await phonePhoto(), 'image/jpeg');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().photoKey).toBeTruthy();
    const photo = await req('GET', `${site()}/photo`, 'PARTNER');
    expect(photo.headers['content-type']).toBe('image/jpeg');
    const meta = await sharp(photo.rawPayload).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1920, 1280]);
    expect(meta.exif).toBeUndefined();
  });

  it('une nouvelle photo remplace l’ancienne ; « Retirer » l’efface', async () => {
    const png = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#1F5F6B' },
    })
      .png()
      .toBuffer();
    const before = (await prisma.site.findUniqueOrThrow({ where: { id: siteId } })).photoKey;
    const res = await req('PUT', `${site()}/photo`, 'MANAGER', png, 'image/png');
    expect(res.json().photoKey).not.toBe(before);
    expect(await storedFiles()).toBe(1);
    expect((await req('DELETE', `${site()}/photo`, 'OWNER')).statusCode).toBe(204);
    expect(await storedFiles()).toBe(0);
    expect((await req('GET', `${site()}/photo`, 'OWNER')).statusCode).toBe(404);
  });
});

describe('W19 : page publique', () => {
  it('montre la photo, les horaires et les équipements, seulement une fois publiée', async () => {
    await req('PUT', `${site()}/photo`, 'OWNER', await phonePhoto(), 'image/jpeg');
    expect((await req('GET', `/public/sites/${slug}`, null)).statusCode).toBe(404);
    expect((await req('GET', `/public/sites/${slug}/photo`, null)).statusCode).toBe(404);

    await req('PATCH', site(), 'OWNER', { isPublic: true });
    const page = (await req('GET', `/public/sites/${slug}`, null)).json<PublicSite>();
    const { photoKey } = await prisma.site.findUniqueOrThrow({ where: { id: siteId } });
    expect(page).toMatchObject({
      photoUrl: `/public/sites/${slug}/photo?v=${photoVersion(photoKey!)}`,
      access: { days: 'EVERY_DAY', opensAt: '07:00', closesAt: '21:00' },
      amenities: ['CODE_GATE', 'VIDEO_SURVEILLANCE'],
    });
    const photo = await req('GET', page.photoUrl!, null);
    expect(photo.statusCode).toBe(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    expect(photo.headers['cache-control']).toBe('public, max-age=86400');

    // Sans horaires : rien n'est affiché plutôt qu'une information fausse.
    await req('PATCH', site(), 'OWNER', {
      accessDays: null,
      accessOpensAt: null,
      accessClosesAt: null,
    });
    expect((await req('GET', `/public/sites/${slug}`, null)).json<PublicSite>().access).toBeNull();
  });
});
