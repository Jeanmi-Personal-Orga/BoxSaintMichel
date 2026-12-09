import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, encrypt } from './crypto.ts';

describe('chiffrement AES-256-GCM', () => {
  it('chiffre et déchiffre, avec un résultat différent à chaque fois', () => {
    const a = encrypt('1234#');
    expect(a).toMatch(/^v1\./);
    expect(a).not.toContain('1234');
    expect(encrypt('1234#')).not.toBe(a);
    expect(decrypt(a)).toBe('1234#');
  });

  it('refuse une valeur modifiée ou une autre clé', () => {
    const stored = encrypt('code');
    const tampered = stored.slice(0, -2) + (stored.endsWith('A') ? 'BB' : 'AA');
    expect(() => decrypt(tampered)).toThrow();
    expect(() => decrypt(stored, randomBytes(32))).toThrow();
  });
});
