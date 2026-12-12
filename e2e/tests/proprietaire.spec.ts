import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { PASSWORD, ownerWithSite, signIn, uniqueEmail, uniqueName } from './outils.ts';

const PHOTO = fileURLToPath(new URL('../fichiers/piece-identite.png', import.meta.url));

/**
 * Parcours du propriétaire : inscription, prise en main (société, site, box), bail d'un
 * nouveau locataire, encaissement du dépôt de garantie et reçu.
 */
test('un propriétaire s’inscrit, loue un box et encaisse le dépôt de garantie', async ({
  page,
}) => {
  const email = uniqueEmail('proprietaire');
  const companyName = uniqueName('SCI');
  const siteName = uniqueName('Les Box');

  await test.step('inscription', async () => {
    await page.goto('/inscription');
    await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
    await page.getByLabel('Prénom').fill('Claire');
    await page.getByLabel('Nom', { exact: true }).fill('Martin');
    await page.getByLabel('Adresse email').fill(email);
    await page.getByLabel('Mot de passe').fill(PASSWORD);
    await page.getByLabel(/J’accepte les conditions/).check();
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    // Première page de l'espace : sa navigation peut être lente quand les parcours tournent ensemble.
    await expect(page.getByRole('heading', { name: 'Votre société' })).toBeVisible({
      timeout: 60_000,
    });
  });

  await test.step('prise en main : société, site et box', async () => {
    await page.getByLabel('Nom de la société').fill(companyName);
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByRole('heading', { name: 'Votre premier site' })).toBeVisible();
    await page.getByLabel('Nom du site').fill(siteName);
    await page.getByLabel('Adresse').fill('12 rue du Moulin, 35000 Rennes');
    await page.getByRole('button', { name: 'Continuer' }).click();

    await expect(page.getByRole('heading', { name: 'Ajoutez vos box' })).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter les box à la main' }).click();
    await page.getByRole('button', { name: 'Ajouter un box' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Référence').fill('C01');
    await sheet.getByLabel('Loyer mensuel (€)').fill('75');
    await sheet.getByLabel('Dépôt de garantie (€)').fill('150');
    await sheet.getByLabel('Surface (m²)').fill('12');
    await sheet.getByRole('button', { name: 'Ajouter le box' }).click();
    // Le premier box ajouté ouvre l'étape suivante, la liste reste dans le résumé.
    await expect(page.getByRole('button', { name: /Vos box \(fait\) 1 box/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vos associés' })).toBeVisible();
    await page.getByRole('button', { name: 'Passer cette étape' }).click();
    await expect(page).toHaveURL(/\/gestion\/[0-9a-f-]{36}$/);
    await expect(page.getByText(companyName).first()).toBeVisible();
  });

  await test.step('bail d’un nouveau locataire sur le box C01', async () => {
    await page.getByRole('link', { name: 'Sites et box' }).click();
    await expect(page.getByRole('heading', { name: 'Sites et box' })).toBeVisible();
    await page
      .getByRole('main')
      .getByRole('link', { name: new RegExp(siteName) })
      .click();
    await expect(page.getByRole('heading', { name: siteName })).toBeVisible();
    await page.getByRole('button', { name: 'Box C01' }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Ouvrir la fiche' }).click();
    await expect(page.getByRole('heading', { name: /Box C01/ })).toBeVisible();
    await page.getByRole('button', { name: 'Créer un bail' }).click();

    const lease = page.getByRole('dialog', { name: 'Créer un bail' });
    await lease.getByRole('button', { name: 'Ajouter un nouveau locataire' }).click();
    const tenant = page.getByRole('dialog', { name: 'Ajouter un locataire' });
    await tenant.getByLabel('Prénom').fill('Thomas');
    await tenant.getByLabel('Nom', { exact: true }).fill('Leroy');
    await tenant.getByLabel('Email').fill(uniqueEmail('locataire'));
    await tenant.getByRole('button', { name: 'Ajouter le locataire' }).click();
    await expect(tenant).toBeHidden();

    await expect(lease.getByLabel('Locataire')).not.toHaveValue('');
    await lease.getByRole('button', { name: 'Créer le bail' }).click();
    await expect(lease).toBeHidden();

    await page.getByRole('button', { name: 'Activer le bail' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Activer le bail' }).click();
    await expect(
      page.getByText('Bail de Thomas Leroy activé. Le box C01 est occupé.'),
    ).toBeVisible();
  });

  await test.step('encaissement du dépôt de garantie', async () => {
    await page.getByRole('link', { name: 'Paiements' }).click();
    await expect(page.getByRole('heading', { name: 'Paiements' })).toBeVisible();
    const deposit = page.getByRole('row').filter({ hasText: /[Dd]épôt/ });
    await deposit.getByText('Marquer comme reçu').click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('radio', { name: 'Chèque' }).click();
    await sheet.getByRole('button', { name: 'Marquer comme reçu' }).click();
    await expect(sheet).toBeHidden();
    await expect(deposit.getByRole('link', { name: 'Reçu' })).toBeVisible();
  });
});

/**
 * Présentation du site (W19) : le propriétaire règle la photo, les horaires d'accès et les
 * équipements ; la page publique les affiche sous le titre, comme la maquette « Web / E / 01 ».
 */
test('un propriétaire présente son site : photo, horaires et équipements', async ({ page }) => {
  const owner = await ownerWithSite();
  const { id: companyId } = owner.company;

  await test.step('il les règle depuis « Modifier le site »', async () => {
    await signIn(page, owner.email);
    await page.goto(`/gestion/${companyId}/sites/${owner.site.id}`);
    await page.getByRole('button', { name: 'Modifier le site' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('input[type=file]').setInputFiles(PHOTO);
    await expect(page.getByText('Photo du site enregistrée.')).toBeVisible();
    await expect(sheet.getByRole('img', { name: /Photo actuelle du site/ })).toBeVisible();

    await sheet.getByLabel('Jours').selectOption({ label: '7j/7' });
    await sheet.getByLabel('Ouverture').fill('07:00');
    await sheet.getByLabel('Fermeture').fill('21:00');
    await sheet.getByLabel('Portail à code individuel').check();
    await sheet.getByLabel('Vidéosurveillance').check();
    await sheet.getByRole('button', { name: 'Enregistrer le site' }).click();
    await expect(sheet).toBeHidden();
  });

  await test.step('la page publique les affiche', async () => {
    await page.goto(`/sites/${owner.site.publicSlug}`);
    const highlights = page.getByRole('list', { name: 'Le site' });
    await expect(highlights).toContainText('Accès 7j/7, de 7h à 21h');
    await expect(highlights).toContainText('Portail à code individuel');
    await expect(highlights).toContainText('Vidéosurveillance');
    await expect(highlights).toContainText('Sans engagement, préavis d’un mois');
    const photo = page.getByRole('img', { name: `Le site ${owner.site.name}` });
    await expect(photo).toBeVisible();
    // L'image est bien arrivée (servie par l'API, réencodée en JPEG).
    await expect
      .poll(() =>
        photo.evaluate((img) => (img as { complete: boolean; naturalWidth: number }).naturalWidth),
      )
      .toBeGreaterThan(0);
  });
});
