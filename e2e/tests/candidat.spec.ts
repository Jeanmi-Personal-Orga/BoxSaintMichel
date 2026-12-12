import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { PASSWORD, api, ownerWithSite, signIn, uniqueEmail } from './outils.ts';

const PIECE = fileURLToPath(new URL('../fichiers/piece-identite.png', import.meta.url));

/**
 * Parcours du candidat : demande d'un box sur la page publique du site, pièce d'identité,
 * acceptation par le propriétaire, signature du bail.
 */
test('un candidat demande un box, le propriétaire accepte, le candidat signe son bail', async ({
  page,
  browser,
}) => {
  const owner = await ownerWithSite();
  const email = uniqueEmail('candidat');

  await test.step('demande sur la page publique du site', async () => {
    await page.goto(`/sites/${owner.site.publicSlug}`);
    await expect(page.getByRole('link', { name: `${owner.site.name} par Loumybox` })).toBeVisible();
    await page
      .getByRole('list', { name: 'Box libres' })
      .getByRole('button', { name: /B01/ })
      .click();
    await page.getByRole('link', { name: 'Demander ce box' }).click();

    await expect(page.getByText('Étape 1 sur 3 · Votre box')).toBeVisible();
    await page.getByLabel('Usage du box (facultatif)').fill('Meubles et cartons');
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByText('Étape 2 sur 3 · Votre compte')).toBeVisible();
    await page.getByLabel('Prénom').fill('Lucas');
    await page.getByLabel('Nom', { exact: true }).fill('Moreau');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Téléphone').fill('06 12 34 56 78');
    await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
    await page.getByLabel('Confirmer le mot de passe').fill(PASSWORD);
    await page.getByLabel(/J’accepte/).check();
    await page.getByRole('button', { name: 'Créer mon compte et continuer' }).click();

    await expect(page.getByText('Étape 3 sur 3 · Paiement')).toBeVisible();
    await page.getByText('Chèque', { exact: true }).click();
    await page.getByRole('button', { name: 'Envoyer ma demande' }).click();
    await expect(page.getByRole('heading', { name: 'Demande envoyée' })).toBeVisible();
  });

  await test.step('pièce d’identité', async () => {
    await page.getByRole('link', { name: 'Envoyer mes pièces' }).click();
    await expect(page.getByRole('heading', { name: 'Vos pièces' })).toBeVisible();
    await page
      .getByRole('listitem')
      .filter({ hasText: /Pièce d['’]identité/ })
      .first()
      .getByRole('button', { name: 'Importer' })
      .click();
    await page.getByLabel('Fichier').setInputFiles(PIECE);
    await page.getByLabel('Valable jusqu’au').fill('2031-08-14');
    await page.getByLabel('J’accepte que ces documents soient transmis au propriétaire.').check();
    await page.getByRole('button', { name: 'Envoyer la pièce' }).click();
    await expect(page.getByText(/Pièce d['’]identité envoyée\./)).toBeVisible();
  });

  await test.step('le propriétaire valide la pièce et accepte la demande', async () => {
    const context = await browser.newContext();
    const ownerPage = await context.newPage();
    await signIn(ownerPage, owner.email);
    const { items } = await api<{ items: { id: string }[] }>(
      'GET',
      `/companies/${owner.company.id}/applications`,
      owner.token,
    );
    expect(items).toHaveLength(1);
    await ownerPage.goto(`/gestion/${owner.company.id}/demandes?demande=${items[0]!.id}`);
    const sheet = ownerPage.getByRole('dialog');
    await expect(sheet.getByText('Lucas Moreau').first()).toBeVisible();
    await sheet
      .getByRole('listitem')
      .filter({ hasText: /Pièce d['’]identité/ })
      .getByRole('button', { name: 'Valider' })
      .click();
    await expect(ownerPage.getByText(/Pièce d['’]identité validée\./)).toBeVisible();
    await sheet.getByRole('button', { name: 'Accepter la demande' }).click();
    await ownerPage
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Accepter la demande' })
      .click();
    await expect(ownerPage.getByText(/acceptée\. Le bail/)).toBeVisible();
    await context.close();
  });

  await test.step('le candidat signe son bail', async () => {
    await page.goto('/espace');
    await page.getByRole('link', { name: 'Lire et signer le bail' }).click();
    await expect(page.getByRole('heading', { name: 'Votre bail' })).toBeVisible();
    await expect(page.getByText('Bail de location · Box B01')).toBeVisible();
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Télécharger le bail en PDF' }).click(),
    ]);
    expect(pdf.suggestedFilename()).toMatch(/^bail-b01-.+\.pdf$/);
    await page.getByLabel('Nom et prénom').fill('Lucas Moreau');
    await page.getByLabel('J’ai lu le bail et j’en accepte les conditions.').check();
    await page.getByRole('button', { name: 'Signer le bail' }).click();
    await expect(page.getByRole('heading', { name: 'Bail signé' })).toBeVisible();
    await expect(
      page.getByText(`Remettez un chèque à l’ordre de ${owner.company.name}`),
    ).toBeVisible();
  });
});
