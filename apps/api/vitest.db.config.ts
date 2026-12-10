import { defineConfig } from 'vitest/config';

/** Tests d'intégration : un fichier à la fois, sur la base « …_test » (scripts/test-db.ts). */
export default defineConfig({
  test: {
    include: ['src/**/*.db.test.ts'],
    setupFiles: ['src/db-test-guard.ts'],
    fileParallelism: false,
  },
});
