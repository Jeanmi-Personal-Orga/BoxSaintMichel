import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES } from '@loumybox/shared';

/**
 * Contrôle d'un fichier avant l'envoi, avec les messages de la charte éditoriale. L'API refait
 * ces contrôles (elle lit même le vrai type dans le fichier) : ici, c'est pour répondre tout de suite.
 */
export function checkUpload(file: { name: string; size: number; type: string }): string | null {
  if (!(DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'Ce fichier n’est ni un PDF ni une photo (JPEG, PNG ou WebP). Enregistrez-le dans l’un de ces formats.';
  }
  if (file.size > DOCUMENT_MAX_BYTES) {
    return 'Ce fichier dépasse 10 Mo. Envoyez une photo ou un PDF plus léger.';
  }
  if (file.size === 0) return 'Ce fichier est vide. Choisissez-en un autre.';
  return null;
}

/** « 1 Ko », « 2,4 Mo ». */
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
