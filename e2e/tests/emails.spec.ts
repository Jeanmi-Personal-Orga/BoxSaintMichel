import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { API_URL, api, ownerWithSite, signIn, today, uniqueEmail } from './outils.ts';

/** Secret de la réception en développement (`INBOUND_WEBHOOK_SECRET`). */
const INBOUND_SECRET = process.env.E2E_INBOUND_SECRET ?? 'dev-only-inbound-secret';

/** Une photo d'exemple, envoyée comme pièce jointe. */
const PHOTO = new URL('../fichiers/piece-identite.png', import.meta.url);

/**
 * Emails rangés (E2, E3) : un email reçu d'un locataire connu apparaît sur la fiche de son box,
 * et s'ouvre dans « Documents et emails ». Sa pièce jointe est rangée parmi les documents du box
 * (W18) ; celle qui n'est ni un PDF ni une photo est signalée.
 */
test('un email reçu d’un locataire apparaît sur la fiche de son box', async ({ page }) => {
  const owner = await ownerWithSite();
  const { id: companyId } = owner.company;
  const box = owner.units[0]!;
  const email = uniqueEmail('locataire');
  const tenant = await api<{ id: string }>('POST', `/companies/${companyId}/tenants`, owner.token, {
    firstName: 'Sophie',
    lastName: 'Bernard',
    email,
  });
  const lease = await api<{ id: string }>('POST', `/companies/${companyId}/leases`, owner.token, {
    unitId: box.id,
    tenantId: tenant.id,
    startDate: today(),
  });
  await api('POST', `/companies/${companyId}/leases/${lease.id}/activate`, owner.token);
  const { inboundEmail } = await api<{ inboundEmail: string }>(
    'GET',
    `/companies/${companyId}/vault`,
    owner.token,
  );

  await test.step('le service d’emails remet l’email reçu', async () => {
    const response = await fetch(`${API_URL}/webhooks/inbound-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-loumybox-secret': INBOUND_SECRET },
      body: JSON.stringify({
        messageId: `<${lease.id}@exemple.fr>`,
        from: `Sophie Bernard <${email}>`,
        to: [inboundEmail],
        subject: 'Attestation d’assurance 2027',
        text: 'Bonjour,\n\nVoici mon attestation d’assurance pour 2027.\n\nSophie',
        attachments: [
          {
            filename: 'attestation-2027.png',
            contentType: 'image/png',
            content: (await readFile(PHOTO)).toString('base64'),
          },
          { filename: 'tableau.xlsx', content: Buffer.from('PK tableur').toString('base64') },
        ],
      }),
    });
    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({
      tenantId: tenant.id,
      unitId: box.id,
      attachmentCount: 1,
      droppedAttachments: ['tableau.xlsx'],
    });
  });

  await test.step('le propriétaire le voit sur la fiche du box et l’ouvre', async () => {
    await signIn(page, owner.email);
    await page.goto(`/gestion/${companyId}/box/${box.id}`);
    const emails = page.getByRole('region', { name: 'Emails' });
    const row = emails.getByRole('link', { name: /Attestation d’assurance 2027/ });
    await expect(row).toContainText('Sophie Bernard');
    await row.click();

    await expect(page).toHaveURL(new RegExp(`/documents\\?box=${box.id}&email=`));
    const sheet = page.getByRole('dialog');
    await expect(
      sheet.getByRole('heading', { name: 'Attestation d’assurance 2027' }),
    ).toBeVisible();
    await expect(sheet.getByText('Voici mon attestation d’assurance pour 2027.')).toBeVisible();

    const attachments = sheet.getByRole('region', { name: 'Pièces jointes' });
    await expect(attachments.getByText('1 pièce jointe')).toBeVisible();
    await expect(attachments.getByText(/Pièce jointe non gardée : tableau\.xlsx/)).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      attachments.getByRole('link', { name: 'Télécharger : attestation-2027.png' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.png$/);
  });

  await test.step('la pièce jointe est parmi les documents du box', async () => {
    await page.goto(`/gestion/${companyId}/box/${box.id}`);
    const documents = page.getByRole('region', { name: 'Documents' });
    await expect(documents.getByText('attestation-2027.png')).toBeVisible();
    await expect(documents.getByText(/reçu par email/)).toBeVisible();
  });
});
