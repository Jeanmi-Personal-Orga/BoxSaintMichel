import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('email-change');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });
const PASSWORD = 'motdepasse1';
const oldEmail = `ancienne-${run}@example.test`;
const newEmail = `nouvelle-${run}@example.test`;
const otherEmail = `autre-${run}@example.test`;
let userId: string;
let tenantId: string;

const post = (url: string, payload: object, token?: string) =>
  app.inject({
    method: 'POST',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
const login = async (email: string) => post('/auth/login', { email, password: PASSWORD });
const tokenOf = async (email: string) => (await login(email)).json().accessToken as string;
const me = async (token: string) =>
  (await app.inject({ url: '/me', headers: { authorization: `Bearer ${token}` } })).json();
/** Jeton du dernier lien `/email/…` envoyé à `to`. */
const lastLink = (to: string) => {
  const message = mailer.sent.filter((m) => m.to === to).at(-1)!;
  return /\/email\/([\w-]+)/.exec(message.text)![1]!;
};

beforeAll(async () => {
  userId = (await createUser(prisma, oldEmail, PASSWORD)).id;
  await createUser(prisma, otherEmail, PASSWORD);
  const company = await prisma.company.create({ data: { name: `SCI ${run}` } });
  tenantId = (
    await prisma.tenant.create({
      data: {
        companyId: company.id,
        userId,
        firstName: 'Test',
        lastName: 'Locataire',
        email: oldEmail,
      },
    })
  ).id;
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W20 : modifier son adresse email', () => {
  it('refuse sans le bon mot de passe, sa propre adresse ou celle d’un autre compte', async () => {
    const token = await tokenOf(oldEmail);
    const wrong = await post('/me/email', { newEmail, currentPassword: 'faux' }, token);
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.details[0].path).toBe('currentPassword');

    const same = await post(
      '/me/email',
      { newEmail: ` ${oldEmail.toUpperCase()} `, currentPassword: PASSWORD },
      token,
    );
    expect(same.statusCode).toBe(400);
    expect(same.json().error.details[0].path).toBe('newEmail');

    const taken = await post(
      '/me/email',
      { newEmail: otherEmail, currentPassword: PASSWORD },
      token,
    );
    expect(taken.statusCode).toBe(409);
    expect(taken.json().error.code).toBe('EMAIL_TAKEN');

    // Sans session : refusé.
    expect((await post('/me/email', { newEmail, currentPassword: PASSWORD })).statusCode).toBe(401);
  });

  it('n’échange l’adresse qu’après le lien envoyé à la nouvelle, puis prévient l’ancienne', async () => {
    const token = await tokenOf(oldEmail);
    const asked = await post('/me/email', { newEmail, currentPassword: PASSWORD }, token);
    expect(asked.statusCode).toBe(202);
    expect(asked.json()).toEqual({ pendingEmail: newEmail });
    const confirm = mailer.sent.at(-1)!;
    expect(confirm.to).toBe(newEmail);
    expect(confirm.subject).toBe('Confirmez votre nouvelle adresse email');
    expect(confirm.text).toContain('valable 24 heures');

    // En attente : l'ancienne adresse reste celle du compte.
    expect(await me(token)).toMatchObject({ email: oldEmail, pendingEmail: newEmail });
    expect((await login(oldEmail)).statusCode).toBe(200);
    expect((await login(newEmail)).statusCode).toBe(401);

    // Une seconde demande remplace la première : son lien ne vaut plus rien.
    const firstLink = lastLink(newEmail);
    await post('/me/email', { newEmail, currentPassword: PASSWORD }, token);
    const link = lastLink(newEmail);
    expect(link).not.toBe(firstLink);
    expect((await post('/auth/email/confirm', { token: firstLink })).statusCode).toBe(400);

    const done = await post('/auth/email/confirm', { token: link });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toEqual({ email: newEmail, reverted: false });
    // Lien à usage unique.
    expect((await post('/auth/email/confirm', { token: link })).json().error.code).toBe(
      'EMAIL_LINK_INVALID',
    );

    // La session reste ouverte ; on se connecte avec la nouvelle adresse seulement.
    expect(await me(token)).toMatchObject({ email: newEmail, pendingEmail: null });
    expect((await login(oldEmail)).statusCode).toBe(401);
    expect((await login(newEmail)).statusCode).toBe(200);
    // La fiche locataire suit : relances et quittances partent à la nouvelle adresse.
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).email).toBe(
      newEmail,
    );

    const notice = mailer.sent.filter((m) => m.to === oldEmail).at(-1)!;
    expect(notice.subject).toBe('Votre adresse email Loumybox a changé');
    expect(notice.text).toContain(newEmail);
    expect(notice.text).toContain('valable 7 jours');
    const audit = await prisma.auditLog.findFirst({
      where: { userId, action: 'EMAIL_CHANGED' },
    });
    expect(audit).not.toBeNull();
  });

  it('le lien envoyé à l’ancienne adresse la remet et déconnecte tous les appareils', async () => {
    const session = (await login(newEmail)).json();
    const revert = lastLink(oldEmail);
    const res = await post('/auth/email/confirm', { token: revert });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ email: oldEmail, reverted: true });
    expect((await login(newEmail)).statusCode).toBe(401);
    expect((await login(oldEmail)).statusCode).toBe(200);
    expect((await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })).email).toBe(
      oldEmail,
    );
    // La session ouverte avec la nouvelle adresse ne se renouvelle plus.
    expect((await post('/auth/refresh', { refreshToken: session.refreshToken })).statusCode).toBe(
      401,
    );
    // Pas de nouvel avis ni de nouveau lien d'annulation.
    expect(mailer.sent.filter((m) => m.to === newEmail && /a changé/.test(m.subject))).toEqual([]);
    expect((await post('/auth/email/confirm', { token: revert })).statusCode).toBe(400);
  });

  it('annuler la demande ; lien expiré ; adresse prise entre-temps', async () => {
    const token = await tokenOf(oldEmail);
    const del = (t: string) =>
      app.inject({ method: 'DELETE', url: '/me/email', headers: { authorization: `Bearer ${t}` } });

    await post('/me/email', { newEmail, currentPassword: PASSWORD }, token);
    const cancelled = lastLink(newEmail);
    expect((await del(token)).statusCode).toBe(204);
    expect((await me(token)).pendingEmail).toBeNull();
    expect((await post('/auth/email/confirm', { token: cancelled })).statusCode).toBe(400);

    await post('/me/email', { newEmail, currentPassword: PASSWORD }, token);
    const expired = lastLink(newEmail);
    await prisma.emailChange.updateMany({
      where: { userId, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await me(token)).pendingEmail).toBeNull();
    expect((await post('/auth/email/confirm', { token: expired })).statusCode).toBe(400);

    await post('/me/email', { newEmail, currentPassword: PASSWORD }, token);
    const late = lastLink(newEmail);
    // Quelqu'un s'inscrit avec cette adresse avant que le lien soit ouvert.
    const squatter = await createUser(prisma, newEmail, PASSWORD);
    const res = await post('/auth/email/confirm', { token: late });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('EMAIL_TAKEN');
    expect((await me(token)).email).toBe(oldEmail);
    // Le lien n'a pas été consommé par l'échec (transaction annulée).
    await prisma.user.delete({ where: { id: squatter.id } });
    expect((await post('/auth/email/confirm', { token: late })).statusCode).toBe(200);
  });
});
