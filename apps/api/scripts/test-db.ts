/**
 * Tests d'intégration sur une base à part (« …_test ») : jamais sur la base de développement,
 * dont ils abîmeraient la démonstration. La base est créée et migrée si besoin.
 * Usage : npm run test:db -w apps/api [-- fichier.db.test]
 */
import { spawnSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database.ts';

const env = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl(process.env.DATABASE_URL),
  NODE_ENV: 'test',
};
const run = (args: string[]) => {
  const result = spawnSync('npx', args, { env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run(['prisma', 'migrate', 'deploy']);
run(['vitest', 'run', '--config', 'vitest.db.config.ts', ...process.argv.slice(2)]);
