import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { expireDocumentRequests } from '../applications/documents.ts';
import { expireApplications } from '../applications/lifecycle.ts';
import { buildApp } from '../app.ts';
import { decryptBuffer } from '../crypto.ts';
import { createMemoryMailer } from '../emails/mailer.ts';
import { createDiskStorage } from '../files/storage.ts';
import { createCompanyWithRoles, createUser, deleteRun, runId } from '../test-utils.ts';

const prisma = new PrismaClient();
const run = runId('cand-docs');
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
const mailer = createMemoryMailer();
let root = '';
let app: ReturnType<typeof buildApp>;

let owner = '';
let partner = '';
let candidate = '';
let stranger = '';
let companyId = '';
let siteId = '';
let slug = '';
const unitIds: string[] = [];

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const json = (method: string, url: string, token: string, payload?: object) =>
  app.inject({ method: method as 'GET', url, payload, headers: auth(token) });
const upload = (
  applicationId: string,
  query: string,
  token = candidate,
  body = PDF,
  type = 'application/pdf',
) =>
  app.inject({
    method: 'POST',
    url: `/me/applications/${applicationId}/documents?${query}`,
    payload: body,
    headers: { ...auth(token), 'content-type': type },
  });
const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const apply = async (unitId: string) =>
  (
    await json('POST', `/public/sites/${slug}/applications`, candidate, {
      unitId,
      firstName: 'Lucas',
      lastName: 'Moreau',
      phone: '06 12 34 56 78',
      paymentPreference: 'CHECK',
    })
  ).json().id as string;
const mine = async (id: string) =>
  ((await json('GET', '/me/applications', candidate)).json().items as { id: string }[]).find(
    (a) => a.id === id,
  ) as unknown as {
    expiresAt: string | null;
    documents: {
      asked: object[];
      consentAt: string | null;
      items: { id: string; type: string; reviewStatus: string }[];
      requests: { status: string }[];
    };
  };

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'loumybox-cand-docs-'));
  app = buildApp({ prisma, storage: createDiskStorage(root), mailer });
  const { company, users } = await createCompanyWithRoles(prisma, run);
  companyId = company.id;
  const site = await prisma.site.create({
    data: {
      companyId,
      name: 'Box Saint-Michel',
      address: '3 avenue',
      publicSlug: `cd-${run}`,
      isPublic: true,
    },
  });
  siteId = site.id;
  slug = site.publicSlug;
  for (const reference of ['B01', 'B02', 'B03']) {
    unitIds.push(
      (
        await prisma.unit.create({
          data: { siteId, reference, monthlyRentCents: 6500, depositCents: 6500 },
        })
      ).id,
    );
  }
  await app.ready();
  const sign = (id: string) => app.jwt.sign({ sub: id }, { expiresIn: 600 });
  owner = sign(users.OWNER.id);
  partner = sign(users.PARTNER.id);
  stranger = sign(users.OUTSIDER.id);
  candidate = sign((await createUser(prisma, `lucas-${run}@example.test`)).id);
});

afterAll(async () => {
  await app.close();
  await deleteRun(prisma, run);
  await prisma.$disconnect();
  await rm(root, { recursive: true, force: true });
});

describe('critère W9 : pièces demandées par le site', () => {
  const url = () => `/companies/${companyId}/sites/${siteId}/document-requirements`;

  it('la pièce d’identité est toujours demandée ; le propriétaire ajoute les autres', async () => {
    expect((await json('GET', url(), partner)).json().items).toEqual([
      { type: 'ID_DOCUMENT', isRequired: true },
    ]);
    const items = [
      { type: 'INSURANCE_CERTIFICATE', isRequired: false },
      { type: 'PROOF_OF_ADDRESS', isRequired: true },
    ];
    expect((await json('PUT', url(), partner, { items })).statusCode).toBe(403);
    const res = await json('PUT', url(), owner, { items });
    expect(res.json().items).toEqual([
      { type: 'ID_DOCUMENT', isRequired: true },
      { type: 'PROOF_OF_ADDRESS', isRequired: true },
      { type: 'INSURANCE_CERTIFICATE', isRequired: false },
    ]);
    const rib = await json('PUT', url(), owner, {
      items: [{ type: 'BANK_DETAILS', isRequired: true }],
    });
    expect(rib.statusCode).toBe(400);
    expect((await app.inject({ url: `/public/sites/${slug}` })).json().documents).toHaveLength(3);
  });
});

describe('critère W9 : dépôt des pièces par le candidat', () => {
  let applicationId = '';

  it('refuse sans accord RGPD, sans date, pièce expirée, pièce non demandée, mauvais format', async () => {
    applicationId = await apply(unitIds[0]!);
    const noConsent = await upload(applicationId, `type=ID_DOCUMENT&validUntil=${future(400)}`);
    expect(noConsent.json().error.code).toBe('CONSENT_REQUIRED');
    const noDate = await upload(applicationId, 'type=ID_DOCUMENT&consent=1');
    expect(noDate.json().error.details[0].path).toBe('validUntil');
    const expired = await upload(
      applicationId,
      `type=ID_DOCUMENT&validUntil=${future(-2)}&consent=1`,
    );
    expect(expired.statusCode).toBe(400);
    expect(expired.json().error.code).toBe('DOCUMENT_EXPIRED');
    expect((await upload(applicationId, 'type=KBIS&consent=1')).json().error.code).toBe(
      'DOCUMENT_NOT_ASKED',
    );
    const text = await upload(
      applicationId,
      'type=PROOF_OF_ADDRESS&consent=1',
      candidate,
      Buffer.from('bonjour'),
      'image/png',
    );
    expect(text.statusCode).toBe(415);
    expect(
      (await upload(applicationId, 'type=PROOF_OF_ADDRESS&consent=1', stranger)).statusCode,
    ).toBe(404);
    expect((await mine(applicationId)).documents.items).toEqual([]);
  });

  it('dépose la pièce chiffrée, garde l’accord, remplace sans doublon', async () => {
    const first = await upload(
      applicationId,
      `type=ID_DOCUMENT&validUntil=${future(400)}&consent=1`,
    );
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({
      type: 'ID_DOCUMENT',
      reviewStatus: 'PENDING',
      validUntil: future(400),
    });
    const stored = await prisma.document.findUniqueOrThrow({ where: { id: first.json().id } });
    const raw = await readFile(join(root, stored.fileKey));
    expect(raw.equals(PDF)).toBe(false);
    expect(decryptBuffer(raw).equals(PDF)).toBe(true);

    // Accord donné une fois : plus besoin de le renvoyer.
    const second = await upload(applicationId, `type=ID_DOCUMENT&validUntil=${future(500)}`);
    expect(second.statusCode).toBe(201);
    const docs = (await mine(applicationId)).documents;
    expect(docs.consentAt).not.toBeNull();
    expect(docs.items.map((d) => d.id)).toEqual([second.json().id]);
    expect(docs.asked).toHaveLength(3);
    await expect(readFile(join(root, stored.fileKey))).rejects.toThrow();
  });

  it('le candidat retire une pièce pas encore validée', async () => {
    const proof = await upload(applicationId, 'type=PROOF_OF_ADDRESS');
    const res = await json(
      'DELETE',
      `/me/applications/${applicationId}/documents/${proof.json().id}`,
      candidate,
    );
    expect(res.statusCode).toBe(204);
    expect((await mine(applicationId)).documents.items.map((d) => d.type)).toEqual(['ID_DOCUMENT']);
  });

  it('propriétaire : valide, redemande avec motif ; le candidat renvoie ; acceptation ensuite', async () => {
    const proof = (await upload(applicationId, 'type=PROOF_OF_ADDRESS')).json();
    const id = (await mine(applicationId)).documents.items.find(
      (d) => d.type === 'ID_DOCUMENT',
    )!.id;
    expect(
      (await json('POST', `/companies/${companyId}/documents/${id}/validate`, partner)).statusCode,
    ).toBe(403);
    const ok = await json('POST', `/companies/${companyId}/documents/${id}/validate`, owner);
    expect(ok.json()).toMatchObject({ reviewStatus: 'VALIDATED' });
    expect(
      (await upload(applicationId, `type=ID_DOCUMENT&validUntil=${future(400)}`)).statusCode,
    ).toBe(409);
    expect(
      (await json('DELETE', `/me/applications/${applicationId}/documents/${id}`, candidate))
        .statusCode,
    ).toBe(409);

    const request = await json(
      'POST',
      `/companies/${companyId}/applications/${applicationId}/document-requests`,
      owner,
      {
        documentType: 'PROOF_OF_ADDRESS',
        reason: 'ILLEGIBLE',
        message: 'La facture est coupée en bas.',
      },
    );
    expect(request.statusCode).toBe(201);
    expect(request.json()).toMatchObject({ status: 'OPEN', reason: 'ILLEGIBLE' });
    const rejected = await prisma.document.findUniqueOrThrow({ where: { id: proof.id } });
    expect(rejected.reviewStatus).toBe('REJECTED');
    const mail = mailer.sent.find((m) => m.subject === 'Une pièce est à renvoyer pour le box B01');
    expect(mail?.text).toContain('justificatif de domicile (illisible)');
    expect(mail?.text).toContain('La facture est coupée en bas.');
    // Au nom de la société (charte éditoriale).
    expect(mail?.fromName).toMatch(/ via Loumybox$/);
    expect(mail?.text).toContain(`/espace/demandes/${applicationId}/pieces`);

    const accept = `/companies/${companyId}/applications/${applicationId}/accept`;
    expect((await json('POST', accept, owner)).json().error.code).toBe('DOCUMENTS_NOT_VALIDATED');

    const again = await upload(applicationId, 'type=PROOF_OF_ADDRESS');
    expect(again.statusCode).toBe(201);
    const docs = (await mine(applicationId)).documents;
    expect(docs.requests[0]).toMatchObject({ status: 'FULFILLED' });
    expect(docs.items.map((d) => d.reviewStatus)).toEqual(['VALIDATED', 'PENDING']);
    await json('POST', `/companies/${companyId}/documents/${again.json().id}/validate`, owner);
    expect((await json('POST', accept, owner)).statusCode).toBe(200);

    const detail = (
      await json('GET', `/companies/${companyId}/applications/${applicationId}`, owner)
    ).json();
    expect(detail.askedDocuments).toHaveLength(3);
    expect(detail.documentRequests[0]).toMatchObject({
      documentType: 'PROOF_OF_ADDRESS',
      status: 'FULFILLED',
    });
  });

  it('sans pièce renvoyée sous 7 jours, la demande est annulée et le box libéré', async () => {
    const other = await apply(unitIds[1]!);
    await json('POST', `/companies/${companyId}/applications/${other}/document-requests`, owner, {
      documentType: 'ID_DOCUMENT',
      reason: 'EXPIRED',
    });
    const now = new Date(Date.now() + 8 * 864e5);
    expect(await expireDocumentRequests(prisma, now)).toBeGreaterThanOrEqual(1);
    const application = await prisma.application.findUniqueOrThrow({ where: { id: other } });
    expect(application.status).toBe('CANCELLED');
    expect((await prisma.unit.findUniqueOrThrow({ where: { id: unitIds[1]! } })).status).toBe(
      'FREE',
    );
    const request = await prisma.documentRequest.findFirstOrThrow({
      where: { applicationId: other },
    });
    expect(request.status).toBe('EXPIRED');
    expect(await readdir(root)).not.toHaveLength(0);
  });

  it('W15 : une pièce redemandée le 6e jour prolonge la demande jusqu’au délai du candidat', async () => {
    const id = await apply(unitIds[2]!);
    // Demande envoyée il y a 6 jours : elle expirerait demain.
    const sentAt = new Date(Date.now() - 6 * 864e5);
    await prisma.application.update({
      where: { id },
      data: { createdAt: sentAt, expiresAt: new Date(sentAt.getTime() + 7 * 864e5) },
    });
    const requested = await json(
      'POST',
      `/companies/${companyId}/applications/${id}/document-requests`,
      owner,
      { documentType: 'ID_DOCUMENT', reason: 'ILLEGIBLE' },
    );
    expect(requested.statusCode, requested.body).toBe(201);
    const { dueAt } = requested.json() as { dueAt: string };

    const application = await prisma.application.findUniqueOrThrow({ where: { id } });
    expect(application.expiresAt.toISOString()).toBe(dueAt);
    const sheet = await json('GET', `/companies/${companyId}/applications/${id}`, owner);
    expect(sheet.json().expiresAt).toBe(dueAt);
    expect((await mine(id))!.expiresAt).toBe(dueAt);

    // Le lendemain, la tâche de 3 h ne l'expire plus : le candidat a jusqu'au délai donné.
    expect(await expireApplications(prisma, new Date(Date.now() + 2 * 864e5))).toBe(0);
    expect((await prisma.application.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');

    // Une échéance n'est jamais avancée : une demande plus longue que la pièce garde la sienne.
    const later = new Date(new Date(dueAt).getTime() + 3 * 864e5);
    await prisma.application.update({ where: { id }, data: { expiresAt: later } });
    await json('POST', `/companies/${companyId}/applications/${id}/document-requests`, owner, {
      documentType: 'ID_DOCUMENT',
      reason: 'EXPIRED',
    });
    expect((await prisma.application.findUniqueOrThrow({ where: { id } })).expiresAt).toEqual(
      later,
    );

    // Au 9e jour, la demande prolongée accepte toujours la pièce renvoyée (W17).
    await prisma.application.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - 9 * 864e5) },
    });
    const resent = await upload(id, `type=ID_DOCUMENT&validUntil=2031-08-14&consent=1`);
    expect(resent.statusCode, resent.body).toBe(201);
  });
});
