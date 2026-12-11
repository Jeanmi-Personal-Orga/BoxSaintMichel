import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { encrypt } from '../crypto.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import {
  addValidatedId,
  createCompanyWithRoles,
  createUser,
  deleteRun,
  runId,
} from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('candidate');
const mailer = createMemoryMailer();
const app = buildApp({ prisma, mailer });

let owner = '';
let candidate = '';
let stranger = '';
let companyId = '';
let slug = '';
let unitId = '';

const req = (method: string, url: string, token: string, payload?: object) =>
  app.inject({
    method: method as 'GET',
    url,
    payload,
    headers: { authorization: `Bearer ${token}` },
  });
const mine = async () => (await req('GET', '/me/applications', candidate)).json().items;

const inDays = (n: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
    new Date(Date.now() + n * 864e5),
  );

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
  slug = site.publicSlug;
  unitId = (
    await prisma.unit.create({
      data: {
        siteId: site.id,
        reference: 'B18',
        areaM2: 5,
        monthlyRentCents: 6500,
        depositCents: 6500,
      },
    })
  ).id;
  await app.ready();
  const sign = (id: string) => app.jwt.sign({ sub: id }, { expiresIn: 600 });
  owner = sign(users.OWNER.id);
  candidate = sign((await createUser(prisma, `lucas-${run}@example.test`)).id);
  stranger = sign(users.OUTSIDER.id);
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
});

describe('critère W9 : suivi de la demande et signature simulée du bail', () => {
  let applicationId = '';
  let leaseId = '';
  const start = inDays(30);

  it('le candidat suit sa demande : box, société, contact, mode de paiement', async () => {
    const res = await req('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId,
      firstName: 'Lucas',
      lastName: 'Moreau',
      phone: '06 12 34 56 78',
      paymentPreference: 'CHECK',
      desiredStartDate: start,
    });
    applicationId = res.json().id;
    const [item] = await mine();
    expect(item).toMatchObject({
      id: applicationId,
      status: 'PENDING',
      desiredStartDate: start,
      paymentPreference: 'CHECK',
      expiresAt: expect.any(String),
      tenant: { firstName: 'Lucas', lastName: 'Moreau' },
      unit: {
        reference: 'B18',
        areaM2: 5,
        monthlyRentCents: 6500,
        depositCents: 6500,
        site: { name: 'Box Saint-Michel', address: '3 avenue Saint-Michel', publicSlug: slug },
      },
      company: {
        name: `SCI ${run}`,
        contact: { name: expect.any(String), email: `owner-${run}@example.test` },
      },
      lease: null,
    });
  });

  it('acceptée : le bail brouillon commence à la date d’entrée souhaitée', async () => {
    await addValidatedId(prisma, applicationId);
    const res = await req(
      'POST',
      `/companies/${companyId}/applications/${applicationId}/accept`,
      owner,
    );
    expect(res.statusCode).toBe(200);
    const [item] = await mine();
    expect(item.status).toBe('ACCEPTED');
    expect(item.lease).toMatchObject({
      status: 'DRAFT',
      startDate: start,
      monthlyRentCents: 6500,
      depositCents: 6500,
      signedAt: null,
    });
    leaseId = item.lease.id;
    const accepted = mailer.sent.find((m) => m.subject.endsWith('est acceptée'));
    expect(accepted?.text).toContain(`/espace/bail/${leaseId}`);
  });

  it('signature : nom de la fiche exigé, une seule fois, par le locataire seulement', async () => {
    const url = `/me/applications/${applicationId}/sign`;
    const noTerms = await req('POST', url, candidate, { fullName: 'Lucas Moreau' });
    expect(noTerms.statusCode).toBe(400);
    const wrong = await req('POST', url, candidate, { fullName: 'Paul Martin', acceptTerms: true });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error.details[0].path).toBe('fullName');
    expect(
      (await req('POST', url, stranger, { fullName: 'Lucas Moreau', acceptTerms: true }))
        .statusCode,
    ).toBe(404);

    const ok = await req('POST', url, candidate, {
      fullName: '  lucas MOREAU ',
      acceptTerms: true,
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ id: leaseId, signatureMode: 'SIMULATED' });
    const again = await req('POST', url, candidate, {
      fullName: 'Lucas Moreau',
      acceptTerms: true,
    });
    expect(again.statusCode).toBe(409);

    const [item] = await mine();
    expect(item.lease).toMatchObject({ signatureMode: 'SIMULATED', signedAt: expect.any(String) });
    expect(mailer.sent.map((m) => [m.to, m.subject])).toContainEqual([
      `owner-${run}@example.test`,
      'Bail signé pour le box B18',
    ]);
    const log = await prisma.auditLog.findFirst({
      where: { action: 'LEASE_SIGNED', entityId: leaseId },
    });
    expect(log).not.toBeNull();
  });

  it('le propriétaire active le bail : la date de signature est gardée', async () => {
    const signedAt = (await mine())[0].lease.signedAt;
    const res = await req('POST', `/companies/${companyId}/leases/${leaseId}/activate`, owner);
    expect(res.statusCode).toBe(200);
    const [item] = await mine();
    expect(item.lease).toMatchObject({ status: 'ACTIVE', signedAt, accessCode: null });
  });

  it('le code d’accès arrive avec le premier paiement reçu', async () => {
    await prisma.unit.update({
      where: { id: unitId },
      data: { accessCodeEncrypted: encrypt('4821#') },
    });
    expect((await mine())[0].lease).toMatchObject({
      firstPaymentReceived: false,
      accessCode: null,
    });
    const payment = await prisma.payment.findFirstOrThrow({
      where: { leaseId },
      orderBy: { dueDate: 'asc' },
    });
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        amountPaidCents: payment.amountDueCents,
        status: 'PAID',
        paidAt: new Date(),
        method: 'CHECK',
      },
    });
    expect((await mine())[0].lease).toMatchObject({
      firstPaymentReceived: true,
      accessCode: '4821#',
    });
  });

  it('pas de signature tant que la demande n’est pas acceptée', async () => {
    const other = await prisma.unit.create({
      data: {
        siteId: (await prisma.unit.findUniqueOrThrow({ where: { id: unitId } })).siteId,
        reference: 'B19',
        monthlyRentCents: 6500,
        depositCents: 6500,
      },
    });
    const pending = await req('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId: other.id,
      firstName: 'Lucas',
      lastName: 'Moreau',
      phone: '06 12 34 56 78',
      paymentPreference: 'CHECK',
    });
    expect(pending.statusCode).toBe(201);
    const res = await req('POST', `/me/applications/${pending.json().id}/sign`, candidate, {
      fullName: 'Lucas Moreau',
      acceptTerms: true,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('APPLICATION_NOT_ACCEPTED');
    await req('POST', `/me/applications/${pending.json().id}/cancel`, candidate);
  });
});
