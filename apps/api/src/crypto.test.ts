import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, decryptBuffer, encrypt, encryptBuffer } from './crypto.ts';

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

describe('chiffrement des fichiers', () => {
  it('chiffre et déchiffre un contenu binaire', () => {
    const plain = randomBytes(5000);
    const stored = encryptBuffer(plain);
    expect(stored[0]).toBe(1);
    expect(stored.includes(plain.subarray(0, 64))).toBe(false);
    expect(decryptBuffer(stored).equals(plain)).toBe(true);
    expect(encryptBuffer(plain).equals(stored)).toBe(false);
  });

  it('refuse un fichier modifié, tronqué ou une autre clé', () => {
    const stored = encryptBuffer(Buffer.from('%PDF-1.7 pièce'));
    const tampered = Buffer.from(stored);
    tampered[tampered.length - 1]! ^= 1;
    expect(() => decryptBuffer(tampered)).toThrow();
    expect(() => decryptBuffer(stored.subarray(0, 20))).toThrow();
    expect(() => decryptBuffer(stored, randomBytes(32))).toThrow();
  });
});
