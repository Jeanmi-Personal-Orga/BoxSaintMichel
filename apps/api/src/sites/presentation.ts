import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { AppError } from '../errors.ts';
import { sniffMimeType } from '../files/sniff.ts';

/** Largeur et hauteur maximales de la photo gardée : assez pour un grand écran. */
export const SITE_PHOTO_MAX_SIDE = 1920;
/** Au-delà, l'image n'est pas décodée (protection contre les images piégées). */
const MAX_INPUT_PIXELS = 50_000_000;

export const photoRefused = () =>
  new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Envoyez une photo (JPEG, PNG ou WebP).');

/**
 * Photo d'un site (W19) : réencodée en JPEG, tournée selon l'appareil, 1 920 px de côté au plus,
 * sans ses métadonnées (date, appareil, position GPS de la prise de vue). Le fichier envoyé n'est
 * jamais gardé tel quel.
 */
export async function processSitePhoto(data: Buffer) {
  const type = sniffMimeType(data);
  if (!type || type === 'application/pdf') throw photoRefused();
  try {
    return await sharp(data, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: SITE_PHOTO_MAX_SIDE,
        height: SITE_PHOTO_MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new AppError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Cette photo est illisible ou trop grande. Essayez une autre photo.',
    );
  }
}

/** Version de la photo : change avec elle, sans rien dire de son rangement sur le disque. */
export const photoVersion = (photoKey: string) =>
  createHash('sha256').update(photoKey).digest('hex').slice(0, 10);

/** Adresse publique de la photo ; `v` change avec la photo, pour que les navigateurs la rechargent. */
export const publicPhotoUrl = (publicSlug: string, photoKey: string | null) =>
  photoKey ? `/public/sites/${publicSlug}/photo?v=${photoVersion(photoKey)}` : null;

/** Horaires d'accès d'un site, tels que l'API les rend. */
export const siteAccess = (site: {
  accessDays: 'EVERY_DAY' | 'MON_SAT' | 'MON_FRI' | null;
  accessOpensAt: string | null;
  accessClosesAt: string | null;
}) =>
  site.accessDays
    ? { days: site.accessDays, opensAt: site.accessOpensAt, closesAt: site.accessClosesAt }
    : null;
