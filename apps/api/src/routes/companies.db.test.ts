import { type Prisma, PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { assertKeepsAnOwner } from './owners.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('companies');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });

const tokenFor = (userId: string) => app.jwt.sign({ sub: userId }, { expiresIn: 300 });
const req = (method: string, url: string, token?: string, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
/** Jeton d'invitation extrait du lien du dernier email envoyé à `to`. */
const invitationToken = (to: string) => {
  const mail = mailer.sent.findLast((m) => m.to === to);
  return mail?.text.match(/\/invitations\/([\w-]+)/)?.[1] ?? '';
};

beforeAll(() => app.ready());
afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère A2 : un propriétaire invite un associé, qui accepte et ne voit qu’en lecture', () => {
  const ownerEmail = `claire-${run}@example.test`;
  const partnerEmail = `paul-${run}@example.test`;
  let owner = '';
  let partner = '';
  let companyId = '';

  it('le propriétaire crée sa société et invite un associé par email', async () => {
    const claire = await createUser(prisma, ownerEmail);
    owner = tokenFor(claire.id);
    const created = await req('POST', '/companies', owner, { name: `SCI ${run}` });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ legalForm: 'SCI', role: 'OWNER' });
    companyId = created.json().id;

    const invited = await req('POST', `/companies/${companyId}/invitations`, owner, {
      email: partnerEmail.toUpperCase(),
      role: 'PARTNER',
    });
    expect(invited.statusCode).toBe(201);
    expect(invited.json()).toMatchObject({ email: partnerEmail, role: 'PARTNER' });
    expect(invited.json()).not.toHaveProperty('tokenHash');

    const mail = mailer.sent.at(-1)!;
    expect(mail).toMatchObject({
      to: partnerEmail,
      subject: `SCI ${run} vous invite sur Loumybox`,
    });
    expect(mail.text).toContain("en tant qu'associé");
    expect(mail.text).toContain('valable 7 jours');
    expect(mail.html).toContain("Accepter l'invitation");
  });

  it("l'associé crée son compte, voit l'invitation et l'accepte", async () => {
    const reg = await req('POST', '/auth/register', undefined, {
      email: partnerEmail,
      password: 'motdepasse1',
      firstName: 'Paul',
      lastName: 'Associé',
      acceptTerms: true,
    });
    partner = reg.json().accessToken;

    const list = await req('GET', '/invitations', partner);
    expect(list.json().items).toMatchObject([{ role: 'PARTNER', company: { id: companyId } }]);

    const accepted = await req(
      'POST',
      `/invitations/${invitationToken(partnerEmail)}/accept`,
      partner,
    );
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ id: companyId, role: 'PARTNER' });
    expect((await req('GET', '/invitations', partner)).json().items).toEqual([]);
  });

  it("l'associé lit la société et ses membres", async () => {
    expect((await req('GET', `/companies/${companyId}`, partner)).json()).toMatchObject({
      role: 'PARTNER',
    });
    const members = await req('GET', `/companies/${companyId}/members`, partner);
    expect(members.json().items.map((m: { role: string }) => m.role)).toEqual(['OWNER', 'PARTNER']);
  });

  it("l'associé ne peut rien modifier", async () => {
    const members = (await req('GET', `/companies/${companyId}/members`, partner)).json().items;
    const forbidden = [
      req('PATCH', `/companies/${companyId}`, partner, { name: 'Piratée' }),
      req('DELETE', `/companies/${companyId}`, partner),
      req('POST', `/companies/${companyId}/invitations`, partner, {
        email: `x-${run}@example.test`,
        role: 'OWNER',
      }),
      req('GET', `/companies/${companyId}/invitations`, partner),
      req('PATCH', `/companies/${companyId}/members/${members[1].id}`, partner, { role: 'OWNER' }),
      req('DELETE', `/companies/${companyId}/members/${members[0].id}`, partner),
    ];
    for (const res of await Promise.all(forbidden)) {
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('FORBIDDEN');
    }
  });
});

describe('invitations', () => {
  let companyId = '';
  let owner = '';
  const invite = (email: string, role = 'MANAGER') =>
    req('POST', `/companies/${companyId}/invitations`, owner, { email, role });

  beforeAll(async () => {
    const setup = await createCompanyWithRoles(prisma, `${run}-inv`);
    companyId = setup.company.id;
    owner = tokenFor(setup.users.OWNER.id);
  });

  it("refuse d'inviter quelqu'un qui est déjà membre", async () => {
    const res = await invite(`manager-${run}-inv@example.test`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('ALREADY_MEMBER');
  });

  it("refuse l'acceptation depuis un autre compte que l'adresse invitée", async () => {
    const email = `invite-${run}@example.test`;
    await invite(email);
    const other = await createUser(prisma, `autre-${run}@example.test`);
    const res = await req(
      'POST',
      `/invitations/${invitationToken(email)}/accept`,
      tokenFor(other.id),
    );
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('INVITATION_EMAIL_MISMATCH');
  });

  it("remplace l'ancienne invitation quand on réinvite la même adresse", async () => {
    const email = `reinvite-${run}@example.test`;
    await invite(email);
    const first = invitationToken(email);
    await invite(email, 'PARTNER');
    const second = invitationToken(email);
    const user = tokenFor((await createUser(prisma, email)).id);

    expect((await req('POST', `/invitations/${first}/accept`, user)).statusCode).toBe(404);
    const ok = await req('POST', `/invitations/${second}/accept`, user);
    expect(ok.json()).toMatchObject({ role: 'PARTNER' });
    // Une invitation acceptée ne sert pas deux fois.
    const again = await req('POST', `/invitations/${second}/accept`, user);
    expect(again.statusCode).toBe(404);
    expect(again.json().error.code).toBe('INVITATION_INVALID');
  });

  it('refuse une invitation expirée (7 jours)', async () => {
    const email = `expire-${run}@example.test`;
    const created = (await invite(email)).json();
    const expiresIn = created.expiresAt ? new Date(created.expiresAt).getTime() - Date.now() : 0;
    expect(Math.round(expiresIn / (24 * 3600 * 1000))).toBe(7);
    await prisma.invitation.update({
      where: { id: created.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const user = tokenFor((await createUser(prisma, email)).id);
    expect(
      (await req('POST', `/invitations/${invitationToken(email)}/accept`, user)).statusCode,
    ).toBe(404);
  });

  it('liste et annule les invitations en attente', async () => {
    const email = `annule-${run}@example.test`;
    const { id } = (await invite(email)).json();
    const list = (await req('GET', `/companies/${companyId}/invitations`, owner)).json().items;
    expect(list.map((i: { email: string }) => i.email)).toContain(email);
    expect(
      (await req('DELETE', `/companies/${companyId}/invitations/${id}`, owner)).statusCode,
    ).toBe(204);
    expect(
      (await req('DELETE', `/companies/${companyId}/invitations/${id}`, owner)).statusCode,
    ).toBe(404);
  });
});

describe('membres et dernier propriétaire', () => {
  it('refuse de rétrograder ou retirer le dernier propriétaire', async () => {
    const { company, users } = await createCompanyWithRoles(prisma, `${run}-last`);
    const owner = tokenFor(users.OWNER.id);
    const own = await prisma.membership.findFirstOrThrow({
      where: { companyId: company.id, role: 'OWNER' },
    });
    const demote = await req('PATCH', `/companies/${company.id}/members/${own.id}`, owner, {
      role: 'MANAGER',
    });
    expect(demote.statusCode).toBe(409);
    expect(demote.json().error.code).toBe('LAST_OWNER');
    expect(
      (await req('DELETE', `/companies/${company.id}/members/${own.id}`, owner)).statusCode,
    ).toBe(409);
  });

  it('promeut un gestionnaire, puis laisse l’ancien propriétaire partir', async () => {
    const { company, users } = await createCompanyWithRoles(prisma, `${run}-promo`);
    const owner = tokenFor(users.OWNER.id);
    const members = await prisma.membership.findMany({ where: { companyId: company.id } });
    const manager = members.find((m) => m.role === 'MANAGER')!;
    const own = members.find((m) => m.role === 'OWNER')!;
    const promoted = await req('PATCH', `/companies/${company.id}/members/${manager.id}`, owner, {
      role: 'OWNER',
    });
    expect(promoted.json()).toMatchObject({ role: 'OWNER' });
    expect(
      (await req('DELETE', `/companies/${company.id}/members/${own.id}`, owner)).statusCode,
    ).toBe(204);
  });

  it('deux propriétaires qui se retirent en même temps : le second est refusé', async () => {
    const { company } = await createCompanyWithRoles(prisma, `${run}-race`);
    const members = await prisma.membership.findMany({ where: { companyId: company.id } });
    const a = members.find((m) => m.role === 'OWNER')!;
    const b = members.find((m) => m.role === 'MANAGER')!;
    await prisma.membership.update({ where: { id: b.id }, data: { role: 'OWNER' } });

    const leave = (tx: Prisma.TransactionClient, id: string) =>
      assertKeepsAnOwner(tx, company.id, id).then(() => tx.membership.delete({ where: { id } }));

    // A part et garde sa transaction ouverte ; B tente de partir pendant ce temps.
    let aHasLeft!: () => void;
    const aLeft = new Promise<void>((resolve) => (aHasLeft = resolve));
    const first = prisma.$transaction(async (tx) => {
      await leave(tx, a.id);
      aHasLeft();
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    await aLeft;
    const second = prisma.$transaction((tx) => leave(tx, b.id));

    await first;
    await expect(second).rejects.toMatchObject({ code: 'LAST_OWNER' });
    expect(await prisma.membership.count({ where: { companyId: company.id, role: 'OWNER' } })).toBe(
      1,
    );
  });

  it("répond 404 pour un membre d'une autre société", async () => {
    const a = await createCompanyWithRoles(prisma, `${run}-a`);
    const b = await createCompanyWithRoles(prisma, `${run}-b`);
    const foreign = await prisma.membership.findFirstOrThrow({
      where: { companyId: b.company.id },
    });
    const res = await req(
      'DELETE',
      `/companies/${a.company.id}/members/${foreign.id}`,
      tokenFor(a.users.OWNER.id),
    );
    expect(res.statusCode).toBe(404);
  });
});

describe('société : modification et suppression', () => {
  it('modifie nom et SIRET, refuse un IBAN pendant la bêta', async () => {
    const { company, users } = await createCompanyWithRoles(prisma, `${run}-edit`);
    const owner = tokenFor(users.OWNER.id);
    const ok = await req('PATCH', `/companies/${company.id}`, owner, {
      address: '1 rue du Moulin',
      siret: '123 456 789 00012',
    });
    expect(ok.json()).toMatchObject({ address: '1 rue du Moulin', siret: '12345678900012' });
    const iban = await req('PATCH', `/companies/${company.id}`, owner, { iban: 'FR76…' });
    expect(iban.statusCode).toBe(400);
    const manager = await req('PATCH', `/companies/${company.id}`, tokenFor(users.MANAGER.id), {
      name: 'X',
    });
    expect(manager.statusCode).toBe(403);
  });

  it('refuse de supprimer une société qui a un bail actif, accepte avec un bail terminé', async () => {
    const { company, users } = await createCompanyWithRoles(prisma, `${run}-del`);
    const owner = tokenFor(users.OWNER.id);
    const tenant = await prisma.tenant.findFirstOrThrow({ where: { companyId: company.id } });
    const unit = await prisma.unit.create({
      data: {
        reference: 'A01',
        monthlyRentCents: 8500,
        site: {
          create: {
            companyId: company.id,
            name: 'Site',
            address: 'x',
            publicSlug: `del-${run}`,
          },
        },
      },
    });
    const lease = await prisma.lease.create({
      data: {
        unitId: unit.id,
        tenantId: tenant.id,
        startDate: new Date('2026-01-01'),
        monthlyRentCents: 8500,
        depositCents: 8500,
        paymentReference: `LBX-DEL-${run}`,
        status: 'ACTIVE',
        payments: {
          create: {
            amountDueCents: 8500,
            dueDate: new Date('2026-01-05'),
            period: new Date('2026-01-01'),
          },
        },
      },
    });

    const refused = await req('DELETE', `/companies/${company.id}`, owner);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatchObject({
      code: 'COMPANY_HAS_ACTIVE_LEASES',
      message: 'Cette société a encore 1 bail actif. Terminez-les avant de la supprimer.',
    });

    await prisma.lease.update({ where: { id: lease.id }, data: { status: 'ENDED' } });
    expect((await req('DELETE', `/companies/${company.id}`, owner)).statusCode).toBe(204);
    expect(await prisma.company.findUnique({ where: { id: company.id } })).toBeNull();
    expect(await prisma.lease.findUnique({ where: { id: lease.id } })).toBeNull();
    expect(
      await prisma.auditLog.count({ where: { companyId: company.id, action: 'COMPANY_DELETED' } }),
    ).toBe(1);
    await prisma.auditLog.deleteMany({ where: { companyId: company.id } });
  });
});
