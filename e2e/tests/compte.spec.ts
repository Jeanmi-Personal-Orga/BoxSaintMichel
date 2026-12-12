import { expect, test } from '@playwright/test';
import { ownerWithSite, PASSWORD, signIn } from './outils.ts';

// Paramètres du propriétaire (maquette « Web / Navigation / 04 ») : nom, téléphone, mot de passe,
// apparence.
test('le propriétaire modifie son nom, son téléphone et son mot de passe', async ({ page }) => {
  const owner = await ownerWithSite();
  await signIn(page, owner.email);
  await page.goto(`/gestion/${owner.company.id}/compte`);
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
  const account = page.getByRole('main');

  // Nom : il change aussi dans le menu.
  await page.getByRole('button', { name: 'Modifier le nom' }).click();
  const nameDialog = page.getByRole('dialog', { name: 'Modifier le nom' });
  await nameDialog.getByLabel('Prénom').fill('Claire-Anne');
  await nameDialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(nameDialog).toBeHidden();
  await expect(account.getByText('Claire-Anne Martin')).toBeVisible();

  // Téléphone : un numéro invalide est signalé sous le champ.
  await page.getByRole('button', { name: 'Modifier le téléphone' }).click();
  const phoneDialog = page.getByRole('dialog', { name: 'Modifier le téléphone' });
  await phoneDialog.getByLabel('Téléphone').fill('abc');
  await phoneDialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(phoneDialog.getByText('Numéro de téléphone invalide.')).toBeVisible();
  await phoneDialog.getByLabel('Téléphone').fill('06 12 34 56 78');
  await phoneDialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(phoneDialog).toBeHidden();
  await expect(account.getByText('06 12 34 56 78')).toBeVisible();

  // Mot de passe : l'actuel est vérifié, puis la session continue avec le nouveau.
  await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  const passwordDialog = page.getByRole('dialog', { name: 'Changer le mot de passe' });
  await passwordDialog.getByLabel('Mot de passe actuel').fill('mauvais2026');
  await passwordDialog.getByLabel('Nouveau mot de passe').fill('nouveau2026');
  await passwordDialog.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(passwordDialog.getByText('Mot de passe actuel incorrect.')).toBeVisible();
  await passwordDialog.getByLabel('Mot de passe actuel').fill(PASSWORD);
  await passwordDialog.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(page.getByText('Mot de passe changé.', { exact: false })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
  await expect(account.getByText('Claire-Anne Martin')).toBeVisible();

  // Apparence : le thème sombre s'applique tout de suite et reste choisi sur cet appareil.
  const html = page.locator('html');
  await expect(page.getByRole('radio', { name: /Clair/ })).toBeChecked();
  await page.getByRole('radio', { name: /Sombre/ }).check();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(page.getByRole('radio', { name: /Sombre/ })).toBeChecked();
  await page.getByRole('radio', { name: /Clair/ }).check();
  await expect(html).not.toHaveClass(/\bdark\b/);

  // Déconnexion, puis connexion avec le nouveau mot de passe.
  await page.getByRole('main').getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/connexion/);
  await signIn(page, owner.email, 'nouveau2026');
});
