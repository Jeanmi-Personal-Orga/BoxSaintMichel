import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { decrypt } from '../crypto.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { XLSX_TYPE } from '../sites/import.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('sites');
const app = buildApp({ prisma, mailer: createMemoryMailer() });

type Who = 'OWNER' | 'MANAGER' | 'PARTNER' | 'TENANT' | 'OUTSIDER';
const tokens = {} as Record<Who, string>;
let companyId = '';
let otherCompanyId = '';

const req = (
  method: string,
  url: string,
  who: Who,
  payload?: object | Buffer | string,
  contentType?: string,
) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: {
      authorization: `Bearer ${tokens[who]}`,
      ...(contentType ? { 'content-type': contentType } : {}),
    },
  });

const createSite = async (name: string, who: Who = 'OWNER') =>
  (
    await req('POST', `/companies/${companyId}/sites`, who, { name, address: '1 rue du Test' })
  ).json();

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  otherCompanyId = (await prisma.company.findFirstOrThrow({ where: { name: `Autre ${run}` } })).id;
  await app.ready();
  for (const [who, user] of Object.entries(users)) {
    tokens[who as Who] = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
  }
});

afterAll(async () => {
  await app.close();
  await prisma.auditLog.deleteMany({ where: { companyId } });
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère A3 : un fichier Excel de 40 box s’importe sans erreur et les box apparaissent sur le site', () => {
  it('importe les 40 box et les affiche sur le site', async () => {
    const site = await createSite(`Les Box du Moulin ${run}`);
    const file = readFileSync(new URL('../sites/fixtures/40-box.xlsx', import.meta.url));
    const res = await req(
      'POST',
      `/companies/${companyId}/sites/${site.id}/units/import`,
      'MANAGER',
      file,
      XLSX_TYPE,
    );
    expect(res.statusCode).toBe(201);
    expect(res.json().errors).toEqual([]);
    expect(res.json().created).toHaveLength(40);

    const units = (
      await req('GET', `/companies/${companyId}/sites/${site.id}/units`, 'PARTNER')
    ).json().items;
    expect(units).toHaveLength(40);
    expect(units[0]).toEqual({
      id: expect.any(String),
      siteId: site.id,
      reference: 'C01',
      type: 'BOX',
      areaM2: 4.5,
      monthlyRentCents: 6500,
      depositCents: 6500,
      status: 'FREE',
      planX: null,
      planY: null,
      hasAccessCode: false,
    });
    const detail = (await req('GET', `/companies/${companyId}/sites/${site.id}`, 'PARTNER')).json();
    expect(detail.unitCounts).toEqual({ FREE: 40, PENDING: 0, OCCUPIED: 0, total: 40 });
  });
});

describe('import : erreurs', () => {
  it('crée les lignes valides et renvoie les autres, y compris les box déjà présents', async () => {
    const site = await createSite(`Import partiel ${run}`);
    const url = `/companies/${companyId}/sites/${site.id}/units/import`;
    await req('POST', url, 'OWNER', 'Référence;Loyer\nA01;85\n', 'text/csv; charset=utf-8');
    const res = await req(
      'POST',
      url,
      'OWNER',
      'Référence;Loyer\nA01;85\nA02;65\nA03;abc\n',
      'text/csv',
    );
    expect(res.statusCode).toBe(201);
    expect(res.json().created.map((u: { reference: string }) => u.reference)).toEqual(['A02']);
    expect(res.json().errors).toEqual([
      { line: 2, reference: 'A01', message: 'Le box A01 existe déjà sur ce site.' },
      { line: 4, reference: 'A03', message: 'Loyer illisible.' },
    ]);
  });

  it('refuse un autre format que Excel ou CSV (415)', async () => {
    const site = await createSite(`Format ${run}`);
    const res = await req(
      'POST',
      `/companies/${companyId}/sites/${site.id}/units/import`,
      'OWNER',
      { a: 1 },
    );
    expect(res.statusCode).toBe(415);
    expect(res.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('refuse un fichier sans colonnes reconnues (400)', async () => {
    const site = await createSite(`Colonnes ${run}`);
    const res = await req(
      'POST',
      `/companies/${companyId}/sites/${site.id}/units/import`,
      'OWNER',
      'a;b\n1;2\n',
      'text/csv',
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('IMPORT_INVALID_FILE');
  });
});

describe('sites', () => {
  it('donne une adresse publique unique, même entre sociétés, et qui ne change pas au renommage', async () => {
    const a = await createSite(`Box Saint-Michel ${run}`);
    const b = await createSite(`Box Saint-Michel ${run}`);
    expect(b.publicSlug).toBe(`${a.publicSlug}-2`);
    expect(a).toMatchObject({ rentalMode: 'REQUEST', isPublic: false });
    const renamed = (
      await req('PATCH', `/companies/${companyId}/sites/${a.id}`, 'MANAGER', {
        name: 'Nouveau nom',
        isPublic: true,
      })
    ).json();
    expect(renamed).toMatchObject({
      name: 'Nouveau nom',
      isPublic: true,
      publicSlug: a.publicSlug,
    });
  });

  it('liste les sites de la société avec le nombre de box par statut', async () => {
    const items = (await req('GET', `/companies/${companyId}/sites`, 'PARTNER')).json().items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((s: { companyId: string }) => s.companyId === companyId)).toBe(true);
    expect(items[0].unitCounts).toHaveProperty('total');
  });

  it('associé : lecture seule', async () => {
    const site = await createSite(`Lecture ${run}`);
    const writes = await Promise.all([
      req('POST', `/companies/${companyId}/sites`, 'PARTNER', { name: 'x', address: 'y' }),
      req('PATCH', `/companies/${companyId}/sites/${site.id}`, 'PARTNER', { name: 'x' }),
      req('DELETE', `/companies/${companyId}/sites/${site.id}`, 'PARTNER'),
      req('POST', `/companies/${companyId}/sites/${site.id}/units`, 'PARTNER', {
        reference: 'Z1',
        monthlyRentCents: 1,
      }),
      req(
        'POST',
        `/companies/${companyId}/sites/${site.id}/units/import`,
        'PARTNER',
        'Référence;Loyer\nZ;1\n',
        'text/csv',
      ),
    ]);
    expect(writes.map((r) => r.statusCode)).toEqual([403, 403, 403, 403, 403]);
    // Le gestionnaire crée, mais seul le propriétaire supprime un site.
    expect(
      (await req('DELETE', `/companies/${companyId}/sites/${site.id}`, 'MANAGER')).statusCode,
    ).toBe(403);
    expect(
      (await req('DELETE', `/companies/${companyId}/sites/${site.id}`, 'OWNER')).statusCode,
    ).toBe(204);
  });

  it("répond 404 pour le site d'une autre société", async () => {
    const foreign = await prisma.site.create({
      data: {
        companyId: otherCompanyId,
        name: 'Ailleurs',
        address: 'x',
        publicSlug: `ailleurs-${run}`,
      },
    });
    for (const url of [
      `/companies/${companyId}/sites/${foreign.id}`,
      `/companies/${companyId}/sites/${foreign.id}/units`,
    ]) {
      expect((await req('GET', url, 'OWNER')).statusCode).toBe(404);
    }
  });
});

describe('box', () => {
  let siteId = '';
  const unitsUrl = () => `/companies/${companyId}/sites/${siteId}/units`;
  beforeAll(async () => {
    siteId = (await createSite(`Box ${run}`)).id;
  });

  it('crée un box et refuse une référence déjà prise sur le site', async () => {
    const created = await req('POST', unitsUrl(), 'MANAGER', {
      reference: 'A07',
      monthlyRentCents: 8500,
      areaM2: 6,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ reference: 'A07', depositCents: 0, status: 'FREE' });
    const again = await req('POST', unitsUrl(), 'MANAGER', {
      reference: 'A07',
      monthlyRentCents: 1,
    });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toEqual({
      code: 'UNIT_REFERENCE_TAKEN',
      message: 'Le box A07 existe déjà sur ce site.',
    });
  });

  it("refuse de modifier le statut d'un box à la main", async () => {
    const unit = (
      await req('POST', unitsUrl(), 'OWNER', { reference: 'S1', monthlyRentCents: 1 })
    ).json();
    const res = await req('PATCH', `/companies/${companyId}/units/${unit.id}`, 'OWNER', {
      status: 'OCCUPIED',
    });
    expect(res.statusCode).toBe(400);
  });

  it("chiffre le code d'accès, le donne au gestionnaire et trace chaque lecture", async () => {
    const unit = (
      await req('POST', unitsUrl(), 'OWNER', { reference: 'K1', monthlyRentCents: 1 })
    ).json();
    const url = `/companies/${companyId}/units/${unit.id}`;
    expect((await req('PATCH', url, 'MANAGER', { accessCode: '4821#' })).json()).toMatchObject({
      hasAccessCode: true,
    });

    const stored = await prisma.unit.findUniqueOrThrow({ where: { id: unit.id } });
    expect(stored.accessCodeEncrypted).not.toContain('4821');
    expect(decrypt(stored.accessCodeEncrypted!)).toBe('4821#');

    expect((await req('GET', `${url}/access-code`, 'MANAGER')).json()).toEqual({
      accessCode: '4821#',
    });
    expect((await req('GET', `${url}/access-code`, 'PARTNER')).statusCode).toBe(403);
    expect((await req('GET', url, 'PARTNER')).json()).not.toHaveProperty('accessCodeEncrypted');
    expect(
      await prisma.auditLog.count({
        where: { entityId: unit.id, action: 'UNIT_ACCESS_CODE_VIEWED' },
      }),
    ).toBe(1);

    await req('PATCH', url, 'OWNER', { accessCode: null });
    expect((await req('GET', `${url}/access-code`, 'OWNER')).statusCode).toBe(404);
  });

  it('fiche du box : bail en cours, historique, et pièces d’identité cachées à l’associé', async () => {
    const unit = (
      await req('POST', unitsUrl(), 'OWNER', { reference: 'F1', monthlyRentCents: 8500 })
    ).json();
    const tenant = await prisma.tenant.findFirstOrThrow({ where: { companyId } });
    const lease = (status: 'ACTIVE' | 'ENDED', ref: string) =>
      prisma.lease.create({
        data: {
          unitId: unit.id,
          tenantId: tenant.id,
          startDate: new Date('2026-01-01'),
          monthlyRentCents: 8500,
          depositCents: 0,
          paymentReference: `${ref}-${run}`,
          status,
        },
      });
    await lease('ENDED', 'LBX-OLD');
    await lease('ACTIVE', 'LBX-NOW');
    for (const type of ['LEASE', 'ID_DOCUMENT', 'PROOF_OF_ADDRESS'] as const) {
      await prisma.document.create({
        data: {
          companyId,
          unitId: unit.id,
          type,
          fileKey: `${type}-${run}`,
          mimeType: 'application/pdf',
          sizeBytes: 1,
        },
      });
    }
    const url = `/companies/${companyId}/units/${unit.id}`;
    const owner = (await req('GET', url, 'OWNER')).json();
    expect(owner.currentLease).toMatchObject({
      status: 'ACTIVE',
      paymentReference: `LBX-NOW-${run}`,
    });
    expect(owner.pastLeases).toHaveLength(1);
    expect(owner.documents.map((d: { type: string }) => d.type).sort()).toEqual([
      'ID_DOCUMENT',
      'LEASE',
      'PROOF_OF_ADDRESS',
    ]);
    const partner = (await req('GET', url, 'PARTNER')).json();
    expect(partner.documents.map((d: { type: string }) => d.type)).toEqual(['LEASE']);

    // Un box avec un historique de baux ne se supprime pas ; un site avec un bail actif non plus.
    const del = await req('DELETE', url, 'OWNER');
    expect(del.statusCode).toBe(409);
    expect(del.json().error.code).toBe('UNIT_HAS_LEASES');
    const delSite = await req('DELETE', `/companies/${companyId}/sites/${siteId}`, 'OWNER');
    expect(delSite.statusCode).toBe(409);
    expect(delSite.json().error.code).toBe('SITE_HAS_ACTIVE_LEASES');
    await prisma.document.deleteMany({ where: { unitId: unit.id } });
  });

  it("répond 404 pour le box d'une autre société", async () => {
    const site = await prisma.site.create({
      data: {
        companyId: otherCompanyId,
        name: 'Ailleurs 2',
        address: 'x',
        publicSlug: `ailleurs2-${run}`,
        units: { create: { reference: 'X1', monthlyRentCents: 1 } },
      },
      include: { units: true },
    });
    const url = `/companies/${companyId}/units/${site.units[0]!.id}`;
    expect((await req('GET', url, 'OWNER')).statusCode).toBe(404);
    expect((await req('PATCH', url, 'OWNER', { monthlyRentCents: 2 })).statusCode).toBe(404);
    expect((await req('DELETE', url, 'OWNER')).statusCode).toBe(404);
  });

  it('supprime un box sans bail', async () => {
    const unit = (
      await req('POST', unitsUrl(), 'OWNER', { reference: 'D1', monthlyRentCents: 1 })
    ).json();
    expect(
      (await req('DELETE', `/companies/${companyId}/units/${unit.id}`, 'MANAGER')).statusCode,
    ).toBe(204);
  });
});
