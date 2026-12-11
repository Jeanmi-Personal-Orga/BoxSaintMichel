import { describe, expect, it } from 'vitest';
import { BLUR_THRESHOLD, laplacianVariance } from './blur';

const image = (w: number, h: number, pixel: (x: number, y: number) => number) =>
  Array.from({ length: w * h }, (_, i) => pixel(i % w, Math.floor(i / w)));

describe('netteté d’une photo', () => {
  it('un texte net (contrastes forts) passe le seuil', () => {
    const text = image(60, 40, (x, y) => (((x >> 1) + (y >> 2)) % 2 ? 20 : 235));
    expect(laplacianVariance(text, 60, 40)).toBeGreaterThan(BLUR_THRESHOLD);
  });

  it('une image floue (dégradé doux) reste sous le seuil', () => {
    const blurry = image(60, 40, (x, y) => 120 + 30 * Math.sin(x / 9) + 20 * Math.cos(y / 7));
    expect(laplacianVariance(blurry, 60, 40)).toBeLessThan(BLUR_THRESHOLD);
  });

  it('une image unie ou trop petite vaut 0', () => {
    expect(
      laplacianVariance(
        image(10, 10, () => 128),
        10,
        10,
      ),
    ).toBe(0);
    expect(laplacianVariance([1, 2], 2, 1)).toBe(0);
  });
});
