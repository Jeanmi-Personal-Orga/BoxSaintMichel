import { configDefaults, defineConfig } from 'vitest/config';

/**
 * Tests unitaires. Les tests d'intégration (*.db.test.ts) ont leur propre configuration et leur
 * propre base : `npm run test:db` (vitest.db.config.ts).
 */
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'src/**/*.db.test.ts'],
  },
});
