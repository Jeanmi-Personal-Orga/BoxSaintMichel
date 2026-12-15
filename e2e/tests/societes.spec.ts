import { expect, test } from '@playwright/test';
import { api, ownerWithSite, signIn, uniqueEmail, uniqueName } from './outils.ts';

// Plusieurs sociétés (W21, maquette « Web / Navigation / 03 – Sociétés ») : la page Sociétés,
// la vue « Toutes les sociétés », et une nouvelle société par la prise en main.
test('un propriétaire de deux sociétés les suit ensemble et en ajoute une', async ({ page }) => {
  const owner = await ownerWithSite();
  const second = await api<{ id: string; name: string }>('POST', '/companies', owner.token, {
    name: uniqueName('SCI'),
  });
  await api('POST', `/companies/${second.id}/sites`, owner.token, {
    name: uniqueName('Les Box'),
    address: '3 avenue Saint-Michel, 35000 Rennes',
  });
  await api('POST', `/companies/${second.id}/onboarding/complete`, owner.token);

  await signIn(page, owner.email);
  await page.goto(`/gestion/${owner.company.id}`);
  await page.getByRole('link', { name: 'Sociétés' }).click();
  await expect(page.getByRole('heading', { name: 'Sociétés', level: 1 })).toBeVisible();
  const first = page.getByRole('region', { name: owner.company.name });
  await expect(first).toContainText(owner.site.name);
  await expect(first).toContainText('2 box · 0 occupé');
  await expect(page.getByRole('region', { name: second.name })).toBeVisible();

  // Inviter un associé depuis la carte de la société.
  const partner = uniqueEmail('associe');
  await first.getByRole('button', { name: `Inviter un associé à ${owner.company.name}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Adresse email').fill(partner);
  await dialog.getByRole('button', { name: 'Envoyer l’invitation' }).click();
  await expect(dialog).toBeHidden();
  await expect(first).toContainText(partner);

  // « Toutes les sociétés » : le sélecteur de l'en-tête, puis la carte des loyers par société.
  await page.getByRole('link', { name: 'Tableau de bord' }).click();
  await page.getByRole('button', { name: 'Changer de société' }).click();
  await page.getByRole('menuitemradio', { name: 'Toutes les sociétés' }).click();
  await expect(page).toHaveURL(/societes=toutes/);
  const tabs = page.getByRole('group', { name: 'Société' });
  await expect(tabs.getByRole('button', { name: 'Toutes les sociétés' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(tabs.getByRole('button', { name: second.name })).toBeVisible();
  // Le suivi des paiements garde la vue.
  await page
    .locator('[data-sidebar="menu"]')
    .getByRole('link', { name: /^Paiements/ })
    .click();
  await expect(page).toHaveURL(/paiements\?societes=toutes/);
  await expect(page.getByRole('heading', { name: 'Suivi des paiements' })).toBeVisible();

  // Ajouter une société : la prise en main d'une nouvelle société, avec une sortie.
  await page.getByRole('link', { name: 'Sociétés' }).click();
  await page.getByRole('link', { name: 'Ajouter une société' }).click();
  await expect(page.getByRole('link', { name: 'Revenir à mes sociétés' })).toBeVisible();
  const third = uniqueName('SCI');
  await page.getByLabel('Nom de la société').fill(third);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByRole('heading', { name: 'Votre premier site' })).toBeVisible();
  await expect(page).toHaveURL(/prise-en-main\?societe=/);
  await page.getByRole('link', { name: 'Revenir à mes sociétés' }).click();
  await expect(page.getByRole('region', { name: third })).toBeVisible();
});
