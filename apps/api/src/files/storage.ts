import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Fichiers des documents. Charte technique : volume persistant de l'API, jamais servi en accès
 * direct (l'API contrôle les droits, puis envoie le fichier). L'interface permettra de passer
 * à un stockage S3 sans toucher aux routes.
 */
export type FileStorage = {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** Sans erreur si le fichier n'existe plus. */
  delete(key: string): Promise<void>;
};

/** Clé aléatoire, sans nom de fichier ni donnée personnelle ; rangée en sous-dossiers de 256. */
export const newFileKey = () => {
  const id = randomUUID();
  return `${id.slice(0, 2)}/${id}`;
};

const KEY = /^[0-9a-f]{2}\/[0-9a-f-]{36}$/;

export function createDiskStorage(root: string): FileStorage {
  const pathOf = (key: string) => {
    // Les clés viennent de la base, jamais du client ; on vérifie quand même leur forme.
    if (!KEY.test(key)) throw new Error(`Clé de fichier invalide : ${key}`);
    return join(root, key);
  };
  return {
    async put(key, data) {
      const path = pathOf(key);
      await mkdir(join(path, '..'), { recursive: true });
      // Écriture dans un fichier temporaire puis renommage : jamais de fichier à moitié écrit.
      const tmp = `${path}.${randomUUID()}.tmp`;
      await writeFile(tmp, data, { mode: 0o600 });
      await rename(tmp, path);
    },
    async get(key) {
      return readFile(pathOf(key));
    },
    async delete(key) {
      await rm(pathOf(key), { force: true });
    },
  };
}
