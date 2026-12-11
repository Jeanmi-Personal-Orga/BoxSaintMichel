import { describe, expect, it } from 'vitest';
import { testDatabaseName, testDatabaseUrl } from './test-database.ts';

describe('base des tests d’intégration', () => {
  it('ajoute « _test » au nom de la base, une seule fois', () => {
    expect(testDatabaseUrl('postgresql://u:p@db:5432/loumybox')).toBe(
      'postgresql://u:p@db:5432/loumybox_test',
    );
    expect(testDatabaseUrl('postgresql://u:p@db:5432/loumybox_test?schema=public')).toBe(
      'postgresql://u:p@db:5432/loumybox_test?schema=public',
    );
    expect(() => testDatabaseUrl(undefined)).toThrow(/DATABASE_URL/);
  });

  it('ne reconnaît que les bases « _test »', () => {
    expect(testDatabaseName('postgresql://u:p@db:5432/loumybox_test')).toBe('loumybox_test');
    expect(testDatabaseName('postgresql://u:p@db:5432/loumybox')).toBeNull();
    expect(testDatabaseName(undefined)).toBeNull();
  });
});
