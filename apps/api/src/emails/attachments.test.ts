import { DOCUMENT_MAX_BYTES } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import { cleanFileName, sortAttachments } from './attachments.ts';

describe('pièces jointes des emails reçus (W18)', () => {
  it('nettoie le nom : sans chemin ni caractère de contrôle, 120 caractères au plus', () => {
    expect(cleanFileName('../../etc/passwd', 'x')).toBe('passwd');
    expect(cleanFileName('C:\\Users\\Sophie\\attestation.pdf', 'x')).toBe('attestation.pdf');
    expect(cleanFileName('a\u0000b\u001fc.pdf', 'x')).toBe('abc.pdf');
    expect(cleanFileName('   ', 'piece-jointe-1')).toBe('piece-jointe-1');
    expect(cleanFileName(`${'a'.repeat(200)}.pdf`, 'x')).toHaveLength(120);
  });

  it('garde les PDF et les photos de 10 Mo au plus, d’après leur contenu', () => {
    const pdf = Buffer.from('%PDF-1.7 ...');
    const heavy = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(DOCUMENT_MAX_BYTES)]);
    const { kept, dropped } = sortAttachments([
      { filename: 'ok.pdf', content: pdf.toString('base64') },
      { filename: 'lourd.pdf', content: heavy.toString('base64') },
      { filename: 'vide.pdf', content: '' },
      { filename: 'image.png', contentType: 'image/png', content: pdf.toString('base64') },
      { filename: '', content: Buffer.from('texte').toString('base64') },
    ]);
    expect(kept.map((k) => [k.fileName, k.mimeType])).toEqual([
      ['ok.pdf', 'application/pdf'],
      // Annoncée PNG, c'est un PDF : le type vient du contenu.
      ['image.png', 'application/pdf'],
    ]);
    expect(dropped).toEqual(['lourd.pdf', 'vide.pdf', 'piece-jointe-5']);
  });
});
