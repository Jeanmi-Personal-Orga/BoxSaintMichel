import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('public');
const app = buildApp({ prisma, mailer: createMemoryMailer() });

let owner = '';
let candidate = '';
let companyId = '';
let siteId = '';
let slug = '';

const req = (method: string, url: string, token: string | null, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d);
};

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Box Saint-Michel',
      address: '3 avenue Saint-Michel',
      publicSlug: `bsm-${run}`,
      isPublic: true,
    },
  });
  siteId = site.id;
  slug = site.publicSlug;
  await app.ready();
  owner = app.jwt.sign({ sub: users.OWNER.id }, { expiresIn: 600 });
  const user = await createUser(prisma, `lucas-${run}@example.test`);
  candidate = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W8 : dépôt d’une demande avec la date d’entrée souhaitée et l’usage du box', () => {
  const applicant = {
    firstName: 'Lucas',
    lastName: 'Moreau',
    phone: '06 12 34 56 78',
    paymentPreference: 'CHECK',
  };

  it('garde la date d’entrée et l’usage, que le propriétaire retrouve sur la demande', async () => {
    const unit = await prisma.unit.create({
      data: { siteId, reference: 'B18', monthlyRentCents: 6500, depositCents: 6500 },
    });
    const start = day(20);
    const res = await req('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId: unit.id,
      ...applicant,
      desiredStartDate: start,
      usage: 'Meubles et cartons',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ desiredStartDate: start, usage: 'Meubles et cartons' });

    const detail = await req('GET', `/companies/${companyId}/applications/${res.json().id}`, owner);
    expect(detail.json()).toMatchObject({ desiredStartDate: start, usage: 'Meubles et cartons' });
    const list = (await req('GET', `/companies/${companyId}/applications`, owner)).json().items;
    expect(list[0]).toMatchObject({ desiredStartDate: start, usage: 'Meubles et cartons' });
  });

  it('sans date ni usage, la demande passe ; une date passée est refusée sous le champ', async () => {
    const [a, b] = await Promise.all(
      ['B19', 'B20'].map((reference) =>
        prisma.unit.create({ data: { siteId, reference, monthlyRentCents: 5000 } }),
      ),
    );
    const past = await req('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId: a!.id,
      ...applicant,
      desiredStartDate: day(-2),
    });
    expect(past.statusCode).toBe(400);
    expect(past.json().error.details).toEqual([
      { path: 'desiredStartDate', message: "La date d'entrée ne peut pas être passée." },
    ]);
    expect((await prisma.unit.findUniqueOrThrow({ where: { id: a!.id } })).status).toBe('FREE');

    const plain = await req('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId: b!.id,
      ...applicant,
    });
    expect(plain.statusCode).toBe(201);
    expect(plain.json()).toMatchObject({ desiredStartDate: null, usage: null });
  });
});

describe('critère W22 : plan du site de loumybox.fr', () => {
  it('liste les sites publiés, sans session, et jamais un site non publié', async () => {
    await prisma.site.create({
      data: { companyId, name: 'Site privé', address: '1 rue X', publicSlug: `prive-${run}` },
    });
    const res = await req('GET', '/public/sites', null);
    expect(res.statusCode).toBe(200);
    const slugs = res.json().items.map((s: { publicSlug: string }) => s.publicSlug);
    expect(slugs).toContain(slug);
    expect(slugs).not.toContain(`prive-${run}`);
    expect(Object.keys(res.json().items[0]).sort()).toEqual([
      'address',
      'name',
      'publicSlug',
      'updatedAt',
    ]);
  });
});
