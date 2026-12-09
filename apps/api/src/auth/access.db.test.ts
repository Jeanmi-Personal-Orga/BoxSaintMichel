import type { CompanyRole } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';
import type { Access } from './access.ts';

const prisma = new PrismaClient();
const run = runId('access');
const app = buildApp({ prisma });

// Une route de test par niveau d'accès de la spécification de l'API.
const routes: Record<string, Access> = {
  owner: ['OWNER'],
  managers: ['OWNER', 'MANAGER'],
  members: ['OWNER', 'MANAGER', 'PARTNER'],
};
app.register(async (scope) => {
  for (const [name, access] of Object.entries(routes)) {
    scope.get(`/test/companies/:companyId/${name}`, { config: { access } }, async (request) => ({
      role: request.membership.role,
    }));
  }
  scope.get('/test/user', { config: { access: 'user' } }, async (request) => ({
    userId: request.userId,
  }));
});

type Who = CompanyRole | 'TENANT' | 'OUTSIDER';
let companyId = '';
const tokens = {} as Record<Who, string>;

beforeAll(async () => {
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  await app.ready();
  for (const [who, user] of Object.entries(users)) {
    tokens[who as Who] = app.jwt.sign({ sub: user.id }, { expiresIn: 60 });
  }
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

const call = (url: string, token?: string) =>
  app.inject({
    method: 'GET',
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

// Attendu pour chaque route : 200 si le rôle est autorisé, 403 s'il est membre sans le bon rôle,
// 404 s'il n'est pas membre (locataire, autre société) : la société n'est pas révélée.
const matrix: [string, Record<Who, number>][] = [
  ['owner', { OWNER: 200, MANAGER: 403, PARTNER: 403, TENANT: 404, OUTSIDER: 404 }],
  ['managers', { OWNER: 200, MANAGER: 200, PARTNER: 403, TENANT: 404, OUTSIDER: 404 }],
  ['members', { OWNER: 200, MANAGER: 200, PARTNER: 200, TENANT: 404, OUTSIDER: 404 }],
];

describe.each(matrix)('route réservée à « %s »', (route, expected) => {
  it.each(Object.entries(expected))('%s → %i', async (who, status) => {
    const res = await call(`/test/companies/${companyId}/${route}`, tokens[who as Who]);
    expect(res.statusCode).toBe(status);
    if (status === 200) expect(res.json()).toEqual({ role: who });
    if (status === 403) expect(res.json().error.code).toBe('FORBIDDEN');
    if (status === 404) expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('sans jeton → 401', async () => {
    const res = await call(`/test/companies/${companyId}/${route}`);
    expect(res.statusCode).toBe(401);
  });
});

describe('route ouverte à tout utilisateur connecté', () => {
  it.each(['OWNER', 'MANAGER', 'PARTNER', 'TENANT', 'OUTSIDER'] as const)(
    '%s → 200',
    async (who) => {
      expect((await call('/test/user', tokens[who])).statusCode).toBe(200);
    },
  );
});

describe('jetons', () => {
  it('refuse un jeton expiré avec TOKEN_EXPIRED', async () => {
    // Émis il y a une heure, valable 60 secondes : expiré.
    const issuedAnHourAgo = { sub: 'x', iat: Math.floor(Date.now() / 1000) - 3600 };
    const expired = app.jwt.sign(issuedAnHourAgo, { expiresIn: 60 });
    const res = await call('/test/user', expired);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('TOKEN_EXPIRED');
  });

  it('refuse un jeton dont la signature a été modifiée', async () => {
    const forged = `${tokens.OWNER.split('.').slice(0, 2).join('.')}.signature-fausse`;
    const res = await call('/test/user', forged);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });
});

describe('GET /companies/:companyId', () => {
  it.each(['OWNER', 'MANAGER', 'PARTNER'] as const)(
    '%s voit la société et son rôle',
    async (who) => {
      const res = await call(`/companies/${companyId}`, tokens[who]);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: companyId, role: who });
      expect(res.json()).not.toHaveProperty('ibanEncrypted');
    },
  );

  it.each(['TENANT', 'OUTSIDER'] as const)('%s → 404', async (who) => {
    expect((await call(`/companies/${companyId}`, tokens[who])).statusCode).toBe(404);
  });
});
