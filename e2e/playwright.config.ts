import { defineConfig, devices } from '@playwright/test';

/**
 * Parcours clés dans un vrai navigateur, sur la stack Docker déjà lancée
 * (`docker compose up`) : site sur :3000, API sur :4000, Mailpit sur :8025.
 */
export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // Chaque parcours crée ses propres comptes : ils peuvent tourner en parallèle.
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  // Le site compile chaque page à sa première visite en développement.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:3000',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    navigationTimeout: 60_000,
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
