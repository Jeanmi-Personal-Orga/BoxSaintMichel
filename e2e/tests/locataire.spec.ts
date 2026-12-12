import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { PASSWORD, api, lastEmail, ownerWithSite, signIn, today, uniqueEmail } from './outils.ts';

type Payment = { id: string; amountDueCents: number };

const ATTESTATION = fileURLToPath(new URL('../fichiers/piece-identite.png', import.meta.url));

/**
 * Parcours du locataire : le propriétaire l'invite depuis sa fiche, il crée son accès depuis
 * l'email, reçoit son code d'accès par email, retrouve son box, son bail, ses paiements et sa
 * quittance, puis dépose son attestation d'assurance, que le propriétaire valide.
 */
test('un locataire invité crée son accès et retrouve son box, ses paiements et sa quittance', async ({
  page,
  browser,
}) => {
  const owner = await ownerWithSite();
  const email = uniqueEmail('locataire');
  const box = owner.units[0]!;
  const { id: companyId } = owner.company;

  // Bail actif sur le box B01, dépôt et premier loyer reçus, code d'accès saisi.
  const tenant = await api<{ id: string }>('POST', `/companies/${companyId}/tenants`, owner.token, {
    firstName: 'Thomas',
    lastName: 'Leroy',
    email,
  });
  const lease = await api<{ id: string }>('POST', `/companies/${companyId}/leases`, owner.token, {
    unitId: box.id,
    tenantId: tenant.id,
    startDate: today(),
  });
  const { payments } = await api<{ payments: Payment[] }>(
    'POST',
    `/companies/${companyId}/leases/${lease.id}/activate`,
    owner.token,
  );
  for (const payment of payments) {
    await api('POST', `/companies/${companyId}/payments/${payment.id}/confirm`, owner.token, {
      amountCents: payment.amountDueCents,
      paidAt: today(),
      method: 'CHECK',
    });
  }
  await api('PATCH', `/companies/${companyId}/units/${box.id}`, owner.token, {
    accessCode: '4719',
  });
  // Le site attend l'attestation d'assurance de ses locataires.
  await api(
    'PUT',
    `/companies/${companyId}/sites/${owner.site.id}/document-requirements`,
    owner.token,
    { items: [{ type: 'INSURANCE_CERTIFICATE', isRequired: false }] },
  );

  await test.step('le code d’accès lui est envoyé par email', async () => {
    const message = await lastEmail(email, /Votre code d'accès/);
    expect(message.Text).toContain("Code d'accès : 4719");
  });

  await test.step('le propriétaire l’invite depuis sa fiche', async () => {
    const context = await browser.newContext();
    const ownerPage = await context.newPage();
    await signIn(ownerPage, owner.email);
    await ownerPage.goto(`/gestion/${companyId}/locataires/${tenant.id}`);
    await ownerPage.getByRole('button', { name: 'Inviter à son espace' }).click();
    await expect(ownerPage.getByText(`Invitation envoyée à ${email}.`)).toBeVisible();
    await context.close();
  });

  await test.step('il crée son accès depuis l’email', async () => {
    const invitation = await lastEmail(email, /vous invite sur Loumybox/);
    const link = invitation.Text.match(/https?:\/\/\S+\/invitation-locataire\/[\w-]+/)?.[0];
    expect(link).toBeTruthy();
    await page.goto(new URL(link!).pathname);
    await expect(page.getByRole('heading', { name: 'Bonjour Thomas' })).toBeVisible();
    await page.getByRole('link', { name: 'Créer mon accès' }).click();

    await expect(page.getByLabel('Adresse email')).toHaveValue(email);
    await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
    await page.getByLabel('Prénom').fill('Thomas');
    await page.getByLabel('Nom', { exact: true }).fill('Leroy');
    await page.getByLabel('Mot de passe').fill(PASSWORD);
    await page.getByLabel(/J’accepte les conditions/).check();
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await page.getByRole('button', { name: 'Ouvrir mon espace locataire' }).click();
    await expect(page).toHaveURL(/\/espace$/);
  });

  await test.step('son box, son bail, ses paiements et sa quittance', async () => {
    await expect(page.getByText('Code d’accès')).toBeVisible();
    await expect(page.getByText('4719')).toBeVisible();

    const [lease] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /Bail de location/ }).click(),
    ]);
    expect(lease.suggestedFilename()).toMatch(/^bail-.+\.pdf$/);

    await page.getByRole('link', { name: 'Paiements', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Paiements' })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Quittance' }).first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);

    await page.getByRole('link', { name: 'Documents', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mes documents' })).toBeVisible();
    await expect(page.getByText('Quittance', { exact: true }).first()).toBeVisible();
  });

  await test.step('il dépose son attestation d’assurance, le propriétaire la valide', async () => {
    await expect(page.getByText('Attestation d’assurance à déposer')).toBeVisible();
    await page.getByRole('button', { name: 'Déposer', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Déposer un document' });
    const nextYear = `${new Date().getFullYear() + 1}-06-30`;
    await dialog.getByLabel('Valable jusqu’au').fill(nextYear);
    await dialog.getByLabel('Choisir un fichier ou une photo').setInputFiles(ATTESTATION);
    await dialog.getByRole('button', { name: 'Envoyer le document' }).click();
    await expect(page.getByText('Document envoyé au propriétaire.')).toBeVisible();
    await expect(page.getByText(/Transmis, en attente de validation/)).toBeVisible();
    await expect(page.getByText('Attestation d’assurance à déposer')).toBeHidden();

    const notice = await lastEmail(owner.email, /Attestation d’assurance de Thomas Leroy/);
    expect(notice.Text).toContain(`pour le box ${box.reference}`);

    const context = await browser.newContext();
    const ownerPage = await context.newPage();
    await signIn(ownerPage, owner.email);
    await ownerPage.goto(`/gestion/${companyId}/box/${box.id}`);
    await expect(ownerPage.getByText('À vérifier')).toBeVisible();
    await ownerPage.getByRole('button', { name: 'Valider : Attestation d’assurance' }).click();
    await expect(ownerPage.getByText('Document validé : Attestation d’assurance.')).toBeVisible();
    await context.close();

    await page.reload();
    await expect(page.getByText(/Validé, valable jusqu’au 30 juin/)).toBeVisible();
  });
});
