import { authTokensSchema } from '@loumybox/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createCompanyWithRoles, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('auth');
const app = buildApp({ prisma });
const email = `nouveau-${run}@example.test`;
const password = 'motdepasse1';

const post = (url: string, payload: object, token?: string) =>
  app.inject({
    method: 'POST',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
const me = (token: string) =>
  app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${token}` } });

beforeAll(() => app.ready());
afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('inscription et connexion', () => {
  it('crée un compte, enregistre l’acceptation des conditions et connecte', async () => {
    const res = await post('/auth/register', {
      email: `  ${email.toUpperCase()} `,
      password,
      firstName: 'Nina',
      lastName: 'Nouvelle',
      acceptTerms: true,
    });
    expect(res.statusCode).toBe(201);
    const tokens = authTokensSchema.parse(res.json());
    expect(tokens.expiresIn).toBe(900);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.acceptedTermsAt).not.toBeNull();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect((await me(tokens.accessToken)).json()).toMatchObject({ email, companies: [] });
  });

  it('refuse un second compte avec le même email', async () => {
    const res = await post('/auth/register', {
      email,
      password,
      firstName: 'Nina',
      lastName: 'Bis',
      acceptTerms: true,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('EMAIL_TAKEN');
  });

  it('connecte avec le bon mot de passe, quelle que soit la casse de l’email', async () => {
    const res = await post('/auth/login', { email: email.toUpperCase(), password });
    expect(res.statusCode).toBe(200);
    authTokensSchema.parse(res.json());
  });

  it.each([
    ['mauvais mot de passe', email, 'mauvais1'],
    ['email inconnu', `inconnu-${run}@example.test`, password],
  ])('refuse la connexion (%s) avec le même message', async (_label, e, p) => {
    const res = await post('/auth/login', { email: e, password: p });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Email ou mot de passe incorrect.',
    });
  });
});

describe('renouvellement et déconnexion', () => {
  const login = async () => (await post('/auth/login', { email, password })).json();

  it('renouvelle les jetons et invalide l’ancien jeton de renouvellement', async () => {
    const first = await login();
    const res = await post('/auth/refresh', { refreshToken: first.refreshToken });
    expect(res.statusCode).toBe(200);
    const second = authTokensSchema.parse(res.json());
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect((await me(second.accessToken)).statusCode).toBe(200);
  });

  it('ferme toutes les sessions si un ancien jeton de renouvellement revient', async () => {
    const first = await login();
    const second = (await post('/auth/refresh', { refreshToken: first.refreshToken })).json();
    const reuse = await post('/auth/refresh', { refreshToken: first.refreshToken });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe('INVALID_REFRESH_TOKEN');
    // Le jeton légitime le plus récent est lui aussi fermé : l'utilisateur doit se reconnecter.
    expect((await post('/auth/refresh', { refreshToken: second.refreshToken })).statusCode).toBe(
      401,
    );
  });

  it('refuse un jeton de renouvellement inconnu ou expiré', async () => {
    expect((await post('/auth/refresh', { refreshToken: 'inconnu' })).statusCode).toBe(401);
    const tokens = await login();
    await prisma.session.updateMany({
      where: { user: { email }, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await post('/auth/refresh', { refreshToken: tokens.refreshToken })).statusCode).toBe(
      401,
    );
  });

  it('déconnecte : le jeton de renouvellement ne sert plus', async () => {
    const tokens = await login();
    const res = await post(
      '/auth/logout',
      { refreshToken: tokens.refreshToken },
      tokens.accessToken,
    );
    expect(res.statusCode).toBe(204);
    expect((await post('/auth/refresh', { refreshToken: tokens.refreshToken })).statusCode).toBe(
      401,
    );
  });
});

describe('GET /me', () => {
  it('liste les sociétés avec le rôle de l’utilisateur dans chacune', async () => {
    const { company, users } = await createCompanyWithRoles(prisma, run);
    const token = app.jwt.sign({ sub: users.MANAGER.id }, { expiresIn: 60 });
    expect((await me(token)).json()).toMatchObject({
      companies: [{ id: company.id, role: 'MANAGER' }],
      isTenant: false,
    });
    const tenantToken = app.jwt.sign({ sub: users.TENANT.id }, { expiresIn: 60 });
    expect((await me(tenantToken)).json()).toMatchObject({ companies: [], isTenant: true });
  });
});

describe('limitation des tentatives', () => {
  it('bloque la 11e tentative de connexion en 15 minutes (429)', async () => {
    const limited = buildApp({ prisma });
    await limited.ready();
    const attempt = () =>
      limited.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: 'mauvais1' },
        remoteAddress: '203.0.113.7',
      });
    for (let i = 0; i < 10; i++) expect((await attempt()).statusCode).toBe(401);
    const res = await attempt();
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('TOO_MANY_REQUESTS');
    await limited.close();
  });
});
