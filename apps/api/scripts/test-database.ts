/** Base des tests d'intégration : celle de DATABASE_URL suivie de `_test` (loumybox → loumybox_test). */
export function testDatabaseUrl(url: string | undefined): string {
  if (!url) throw new Error('DATABASE_URL manque.');
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, '');
  if (!name) throw new Error('DATABASE_URL ne nomme pas de base.');
  if (!name.endsWith('_test')) parsed.pathname = `/${name}_test`;
  return parsed.toString();
}

/** Nom de la base si c'est une base de test, sinon null. */
export function testDatabaseName(url: string | undefined): string | null {
  if (!url) return null;
  const name = new URL(url).pathname.replace(/^\//, '');
  return name.endsWith('_test') ? name : null;
}
