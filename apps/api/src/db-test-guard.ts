/**
 * Chargé avant chaque test d'intégration (vitest.db.config.ts). Ces tests lancent des tâches
 * qui agissent sur toute la base (expiration des demandes, échéances, fin des baux, données de
 * démonstration) : sur la base de développement, ils abîmeraient la démonstration. Ils ne
 * tournent donc que sur une base dont le nom finit par `_test`.
 */
import { testDatabaseName } from '../scripts/test-database.ts';

const name = testDatabaseName(process.env.DATABASE_URL);
if (!name) {
  throw new Error(
    'Tests d’intégration refusés : DATABASE_URL ne désigne pas une base « …_test ». Lancez « npm run test:db -w apps/api ».',
  );
}
