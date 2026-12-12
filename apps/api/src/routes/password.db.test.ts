import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('password');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });
const email = `oubli-${run}@example.test`;

const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
const login = (password: string) => post('/auth/login', { email, password });
/** Jeton du dernier email envoyé à `email`. */
const lastToken = () => {
  const message = mailer.sent.filter((m) => m.to === email).at(-1)!;
  return /\/mot-de-passe\/([\w-]+)/.exec(message.text)![1]!;
};

beforeAll(async () => {
  await createUser(prisma, email, 'ancien1234');
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W8 : mot de passe oublié', () => {
  it('répond pareil pour une adresse inconnue, sans email', async () => {
    const before = mailer.sent.length;
    const res = await post('/auth/password/forgot', { email: `inconnu-${run}@example.test` });
    expect(res.statusCode).toBe(204);
    expect(mailer.sent.length).toBe(before);
  });

  it('envoie un lien qui change le mot de passe une seule fois et ferme les sessions', async () => {
    const session = (await login('ancien1234')).json();
    expect((await post('/auth/password/forgot', { email })).statusCode).toBe(204);
    const message = mailer.sent.at(-1)!;
    expect(message.subject).toBe('Changer votre mot de passe Loumybox');
    expect(message.text).toContain('valable 60 minutes');
    const token = lastToken();

    const weak = await post('/auth/password/reset', { token, password: 'court' });
    expect(weak.statusCode).toBe(400);

    expect(
      (await post('/auth/password/reset', { token, password: 'nouveau2026' })).statusCode,
    ).toBe(204);
    expect((await login('ancien1234')).statusCode).toBe(401);
    const fresh = (await login('nouveau2026')).json();
    // L'ancienne session ne se renouvelle plus, sans fermer la nouvelle.
    const refresh = await post('/auth/refresh', { refreshToken: session.refreshToken });
    expect(refresh.statusCode).toBe(401);
    expect((await post('/auth/refresh', { refreshToken: fresh.refreshToken })).statusCode).toBe(
      200,
    );

    const again = await post('/auth/password/reset', { token, password: 'encore2026' });
    expect(again.statusCode).toBe(400);
    expect(again.json().error.code).toBe('RESET_LINK_INVALID');
  });

  it('un nouveau lien remplace le précédent ; un lien expiré est refusé', async () => {
    await post('/auth/password/forgot', { email });
    const first = lastToken();
    await post('/auth/password/forgot', { email });
    const second = lastToken();
    expect(
      (await post('/auth/password/reset', { token: first, password: 'premier2026' })).json().error
        .code,
    ).toBe('RESET_LINK_INVALID');
    await prisma.passwordReset.updateMany({
      where: { user: { email }, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(
      (await post('/auth/password/reset', { token: second, password: 'second2026' })).statusCode,
    ).toBe(400);
  });
});
