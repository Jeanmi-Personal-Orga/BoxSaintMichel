import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDiskStorage, newFileKey } from './storage.ts';
import { sniffMimeType } from './sniff.ts';

describe('stockage sur disque', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'loumybox-files-'));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('écrit, relit et supprime un fichier, sans laisser de fichier temporaire', async () => {
    const storage = createDiskStorage(root);
    const key = newFileKey();
    await storage.put(key, Buffer.from('contenu'));
    expect((await storage.get(key)).toString()).toBe('contenu');
    expect(await readdir(join(root, key.slice(0, 2)))).toEqual([key.slice(3)]);
    expect((await readFile(join(root, key))).toString()).toBe('contenu');
    await storage.delete(key);
    await storage.delete(key); // déjà supprimé : pas d'erreur
    await expect(storage.get(key)).rejects.toThrow();
  });

  it('refuse une clé qui sortirait du dossier', async () => {
    const storage = createDiskStorage(root);
    await expect(storage.get('../../etc/passwd')).rejects.toThrow('Clé de fichier invalide');
    await expect(storage.put('ab/../../x', Buffer.from(''))).rejects.toThrow();
  });
});

describe('type réel des fichiers', () => {
  it('reconnaît PDF, JPEG, PNG et WebP', () => {
    expect(sniffMimeType(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
    expect(sniffMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe('image/jpeg');
    expect(sniffMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(
      'image/png',
    );
    expect(sniffMimeType(Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1'))).toBe('image/webp');
  });

  it('refuse le reste', () => {
    expect(sniffMimeType(Buffer.from('<html><script>'))).toBeNull();
    expect(sniffMimeType(Buffer.from('RIFF\x10\x00\x00\x00WAVE', 'latin1'))).toBeNull();
    expect(sniffMimeType(Buffer.alloc(0))).toBeNull();
  });
});
