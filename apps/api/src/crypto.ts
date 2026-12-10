import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from './config.ts';

// AES-256-GCM (charte technique : données sensibles chiffrées en AES-256, clé hors de la base).
// Format stocké : « v1.<iv>.<tag>.<texte chiffré> », en base64url. Le préfixe de version
// permettra de changer de clé ou d'algorithme sans perdre les anciennes valeurs.

export function encrypt(plain: string, key = config.encryptionKey): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function decrypt(stored: string, key = config.encryptionKey): string {
  const [version, iv, tag, data] = stored.split('.');
  if (version !== 'v1' || !iv || !tag || data === undefined) {
    throw new Error('Valeur chiffrée illisible.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(data, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

// Fichiers (pièces d'identité…) : même algorithme, en binaire.
// Format : 1 octet de version (1), IV de 12 octets, tag de 16 octets, puis le contenu chiffré.
const FILE_VERSION = 1;

export function encryptBuffer(plain: Buffer, key = config.encryptionKey): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([FILE_VERSION]), iv, cipher.getAuthTag(), data]);
}

export function decryptBuffer(stored: Buffer, key = config.encryptionKey): Buffer {
  if (stored.length < 29 || stored[0] !== FILE_VERSION) {
    throw new Error('Fichier chiffré illisible.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, stored.subarray(1, 13));
  decipher.setAuthTag(stored.subarray(13, 29));
  return Buffer.concat([decipher.update(stored.subarray(29)), decipher.final()]);
}
