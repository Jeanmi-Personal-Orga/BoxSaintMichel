import { describe, expect, it } from 'vitest';
import { checkUpload, fileSize } from './upload';

describe('envoi de documents', () => {
  it('accepte un PDF ou une photo de 10 Mo au plus', () => {
    expect(checkUpload({ name: 'bail.pdf', size: 200_000, type: 'application/pdf' })).toBeNull();
    expect(checkUpload({ name: 'a.jpg', size: 10 * 1024 * 1024, type: 'image/jpeg' })).toBeNull();
  });

  it('refuse le reste avec le message de la charte', () => {
    expect(checkUpload({ name: 'a.jpg', size: 10 * 1024 * 1024 + 1, type: 'image/jpeg' })).toBe(
      'Ce fichier dépasse 10 Mo. Envoyez une photo ou un PDF plus léger.',
    );
    expect(checkUpload({ name: 'a.docx', size: 10, type: 'application/msword' })).toMatch(
      /ni un PDF/,
    );
    expect(checkUpload({ name: 'a.heic', size: 10, type: '' })).toMatch(/ni un PDF/);
    expect(checkUpload({ name: 'a.pdf', size: 0, type: 'application/pdf' })).toMatch(/vide/);
  });

  it('écrit la taille', () => {
    expect(fileSize(300)).toBe('1 Ko');
    expect(fileSize(2_516_582)).toBe('2,4 Mo');
  });
});
