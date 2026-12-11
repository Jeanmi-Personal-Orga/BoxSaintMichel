/**
 * Contrôle de netteté d'une photo avant l'envoi : variance du laplacien sur l'image en niveaux
 * de gris. Une photo nette (texte, bords) a de forts écarts entre pixels voisins ; une photo
 * floue, très peu. Mesuré dans le navigateur : l'API ne décode pas les images.
 */

/** Sous ce seuil, la photo est jugée floue (mesurée sur l'image réduite à 800 px de large). */
export const BLUR_THRESHOLD = 40;
const MAX_WIDTH = 800;

/** Variance du laplacien (noyau 4-voisins) d'une image en niveaux de gris, ligne par ligne. */
export function laplacianVariance(gray: ArrayLike<number>, width: number, height: number) {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value =
        gray[i - width]! + gray[i + width]! + gray[i - 1]! + gray[i + 1]! - 4 * gray[i]!;
      sum += value;
      sumSq += value * value;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Netteté d'une photo (null pour un PDF ou une image illisible par le navigateur). */
export async function measureSharpness(file: Blob): Promise<number | null> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_WIDTH / bitmap.width);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const { data } = context.getImageData(0, 0, width, height);
    const gray = new Float32Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      gray[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    }
    return laplacianVariance(gray, width, height);
  } catch {
    return null;
  }
}
