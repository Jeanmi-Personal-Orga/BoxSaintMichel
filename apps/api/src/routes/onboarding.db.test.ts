import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { XLSX_TYPE } from '../sites/import.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('onboarding');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });
const moulin = readFileSync(new URL('../sites/fixtures/Box_du_Moulin.xlsx', import.meta.url));

let owner = '';
let manager = '';
let companyId = '';

const req = (
  method: string,
  url: string,
  token: string,
  payload?: object | Buffer,
  type?: string,
) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { authorization: `Bearer ${token}`, ...(type ? { 'content-type': type } : {}) },
  });

beforeAll(async () => {
  const { users } = await createCompanyWithRoles(prisma, run);
  await app.ready();
  manager = app.jwt.sign({ sub: users.MANAGER.id }, { expiresIn: 600 });
  // Nouveau propriétaire : un compte, aucune société (nettoyé par deleteRun, comme sa société).
  const user = await createUser(prisma, `nouveau-${run}@example.test`);
  owner = app.jwt.sign({ sub: user.id }, { expiresIn: 600 });
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W7 : société, premier site, box, associés, avec reprise à l’étape où l’on s’est arrêté', () => {
  let siteId = '';
  const onboarding = async () =>
    (await req('GET', `/companies/${companyId}/onboarding`, owner)).json();

  it('une société créée reprend au premier site, et /me la signale à finir', async () => {
    const res = await req('POST', '/companies', owner, { name: `ABCSCI ${run}` });
    expect(res.statusCode).toBe(201);
    companyId = res.json().id;

    const state = await onboarding();
    expect(state).toEqual({
      step: 'SITE',
      completedAt: null,
      company: { id: companyId, name: `ABCSCI ${run}`, legalForm: 'SCI', siret: null },
      site: null,
      unitCount: 0,
      invitations: [],
    });
    const me = (await req('GET', '/me', owner)).json();
    expect(me.companies).toEqual([
      { id: companyId, name: `ABCSCI ${run}`, role: 'OWNER', onboardedAt: null },
    ]);
  });

  it('un site créé fait passer aux box', async () => {
    const res = await req('POST', `/companies/${companyId}/sites`, owner, {
      name: 'Les Box du Moulin',
      address: '12 chemin du Moulin, 49000 Angers',
      rentalMode: 'DIRECT',
    });
    siteId = res.json().id;
    const state = await onboarding();
    expect(state.step).toBe('UNITS');
    expect(state.site).toEqual({
      id: siteId,
      name: 'Les Box du Moulin',
      address: '12 chemin du Moulin, 49000 Angers',
      rentalMode: 'DIRECT',
    });
  });

  it('l’aperçu de l’import montre les box et les colonnes reconnues sans rien créer', async () => {
    const url = `/companies/${companyId}/sites/${siteId}/units/import?dryRun=1`;
    const res = await req('POST', url, owner, moulin, XLSX_TYPE);
    expect(res.statusCode).toBe(200);
    const preview = res.json();
    expect(preview.columns).toEqual(['Référence', 'Surface', 'Loyer']);
    expect(preview.errors).toEqual([]);
    expect(preview.units).toHaveLength(13);
    expect(preview.units[0]).toEqual({
      line: 2,
      reference: 'A01',
      areaM2: 4,
      monthlyRentCents: 5500,
      depositCents: 0,
    });
    expect(preview.units[9].monthlyRentCents).toBe(9950);
    expect(await prisma.unit.count({ where: { siteId } })).toBe(0);
    expect((await onboarding()).step).toBe('UNITS');
  });

  it('les box importés font passer aux associés ; un second aperçu signale les doublons', async () => {
    const url = `/companies/${companyId}/sites/${siteId}/units/import`;
    const res = await req('POST', url, owner, moulin, XLSX_TYPE);
    expect(res.statusCode).toBe(201);
    expect(res.json().created).toHaveLength(13);

    const again = (await req('POST', `${url}?dryRun=true`, owner, moulin, XLSX_TYPE)).json();
    expect(again.units).toEqual([]);
    expect(again.errors).toHaveLength(13);
    expect(again.errors[0]).toEqual({
      line: 2,
      reference: 'A01',
      message: 'Le box A01 existe déjà sur ce site.',
    });

    const state = await onboarding();
    expect(state.step).toBe('PARTNERS');
    expect(state.unitCount).toBe(13);
  });

  it('les invitations envoyées apparaissent, puis « Terminer » clôt la prise en main', async () => {
    await req('POST', `/companies/${companyId}/invitations`, owner, {
      email: `associe-${run}@example.test`,
      role: 'PARTNER',
    });
    expect((await onboarding()).invitations).toEqual([
      {
        id: expect.any(String),
        email: `associe-${run}@example.test`,
        role: 'PARTNER',
        expiresAt: expect.any(String),
      },
    ]);

    const done = await req('POST', `/companies/${companyId}/onboarding/complete`, owner);
    expect(done.statusCode).toBe(200);
    expect(done.json().step).toBe('DONE');
    const completedAt = done.json().completedAt as string;
    expect(completedAt).toEqual(expect.any(String));

    // Une seconde fois : la date ne change pas.
    const again = await req('POST', `/companies/${companyId}/onboarding/complete`, owner);
    expect(again.json().completedAt).toBe(completedAt);
    const me = (await req('GET', '/me', owner)).json();
    expect(me.companies[0].onboardedAt).toBe(completedAt);
  });

  it('réservé au propriétaire de la société', async () => {
    expect((await req('GET', `/companies/${companyId}/onboarding`, manager)).statusCode).toBe(404);
    const theirs = await prisma.company.findFirstOrThrow({ where: { name: `SCI ${run}` } });
    expect((await req('GET', `/companies/${theirs.id}/onboarding`, manager)).statusCode).toBe(403);
    expect(
      (await req('POST', `/companies/${theirs.id}/onboarding/complete`, manager)).statusCode,
    ).toBe(403);
  });
});
