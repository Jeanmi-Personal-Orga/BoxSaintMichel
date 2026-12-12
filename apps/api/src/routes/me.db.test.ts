import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('me');
const app = buildApp({ prisma });
const email = `profil-${run}@example.test`;

const login = (password: string) =>
  app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
const asUser = (token: string, method: 'PATCH' | 'POST', url: string, payload: object) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });

beforeAll(async () => {
  await createUser(prisma, email, 'ancien1234');
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('PATCH /me : nom et téléphone', () => {
  it('modifie le profil et renvoie le profil complet', async () => {
    const { accessToken } = (await login('ancien1234')).json();
    const res = await asUser(accessToken, 'PATCH', '/me', {
      firstName: ' Claire ',
      lastName: 'Martin',
      phone: '06 12 34 56 78',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      email,
      firstName: 'Claire',
      lastName: 'Martin',
      phone: '06 12 34 56 78',
      companies: [],
    });

    const cleared = await asUser(accessToken, 'PATCH', '/me', { phone: null });
    expect(cleared.json()).toMatchObject({ firstName: 'Claire', phone: null });
  });

  it("refuse un nom vide, un téléphone invalide, l'email et une requête vide", async () => {
    const { accessToken } = (await login('ancien1234')).json();
    const empty = await asUser(accessToken, 'PATCH', '/me', { firstName: '  ' });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.details).toEqual([
      { path: 'firstName', message: 'Indiquez votre prénom.' },
    ]);
    expect((await asUser(accessToken, 'PATCH', '/me', { phone: 'abc' })).statusCode).toBe(400);
    expect((await asUser(accessToken, 'PATCH', '/me', { email: 'x@y.fr' })).statusCode).toBe(400);
    expect((await asUser(accessToken, 'PATCH', '/me', {})).statusCode).toBe(400);
  });

  it('exige une connexion', async () => {
    const res = await app.inject({ method: 'PATCH', url: '/me', payload: { lastName: 'X' } });
    expect(res.statusCode).toBe(401);
  });
});

describe('POST /me/password : changer de mot de passe', () => {
  it('refuse un mot de passe actuel faux, sous son champ, sans rien changer', async () => {
    const { accessToken } = (await login('ancien1234')).json();
    const res = await asUser(accessToken, 'POST', '/me/password', {
      currentPassword: 'mauvais1234',
      newPassword: 'nouveau2026',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details).toEqual([
      { path: 'currentPassword', message: 'Mot de passe actuel incorrect.' },
    ]);
    expect((await login('ancien1234')).statusCode).toBe(200);
  });

  it('applique la règle du mot de passe et refuse le même', async () => {
    const { accessToken } = (await login('ancien1234')).json();
    const weak = await asUser(accessToken, 'POST', '/me/password', {
      currentPassword: 'ancien1234',
      newPassword: 'court',
    });
    expect(weak.statusCode).toBe(400);
    const same = await asUser(accessToken, 'POST', '/me/password', {
      currentPassword: 'ancien1234',
      newPassword: 'ancien1234',
    });
    expect(same.json().error.details[0].path).toBe('newPassword');
  });

  it('change le mot de passe, ferme les autres sessions et en ouvre une nouvelle', async () => {
    const other = (await login('ancien1234')).json();
    const current = (await login('ancien1234')).json();
    const res = await asUser(current.accessToken, 'POST', '/me/password', {
      currentPassword: 'ancien1234',
      newPassword: 'nouveau2026',
    });
    expect(res.statusCode).toBe(200);
    const tokens = res.json();
    expect(tokens).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
    });

    expect((await login('ancien1234')).statusCode).toBe(401);
    expect((await login('nouveau2026')).statusCode).toBe(200);
    for (const old of [other, current]) {
      const refresh = await app.inject({
        method: 'POST',
        url: '/auth/refresh',
        payload: { refreshToken: old.refreshToken },
      });
      expect(refresh.statusCode).toBe(401);
    }
    const fresh = await app.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: { refreshToken: tokens.refreshToken },
    });
    expect(fresh.statusCode).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(
      await prisma.auditLog.count({ where: { userId: user.id, action: 'PASSWORD_CHANGED' } }),
    ).toBe(1);
  });
});
