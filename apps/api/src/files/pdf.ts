import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

// Réglages communs des documents PDF (quittances, reçus, bail) : charte graphique.

const font = (file: string) =>
  fileURLToPath(new URL(`../../assets/fonts/${file}`, import.meta.url));
/** Polices de la charte graphique : Cormorant Garamond pour les titres, Inter pour le texte. */
const FONTS = {
  title: font('CormorantGaramond-Regular.otf'),
  text: font('Inter-Regular.ttf'),
  strong: font('Inter-SemiBold.ttf'),
};
/** Couleurs de la charte graphique : bleu nuit, gris ardoise, filets, bleu pétrole. */
export const INK = '#0F1B2D';
export const MUTED = '#5B6676';
export const RULE = '#E4E7EB';
export const ACCENT = '#1F5F6B';

export const PARIS = 'Europe/Paris';

/** « 1er décembre 2026 ». Dates des colonnes `@db.Date` (minuit UTC) : affichées sans décalage. */
export const longDate = (date: Date, timeZone = 'UTC') =>
  new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone })
    .format(date)
    .replace(/^1 /, '1er ');

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Document A4 aux polices de la charte (« title », « text », « strong »), et la promesse de son
 * contenu une fois `doc.end()` appelé.
 */
export function newPdf(info: { Title: string; Author: string }) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 64, bottom: 64, left: 64, right: 64 },
    info: { ...info, Creator: 'Loumybox' },
  });
  doc.registerFont('title', FONTS.title);
  doc.registerFont('text', FONTS.text);
  doc.registerFont('strong', FONTS.strong);
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  return { doc, done };
}

/** Tableau à deux colonnes séparées par des filets : libellé à gauche, valeur à droite. */
export function drawRows(doc: PDFKit.PDFDocument, rows: [string, string][]) {
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const rule = () =>
    doc
      .moveTo(left, doc.y)
      .lineTo(left + width, doc.y)
      .strokeColor(RULE)
      .lineWidth(0.75)
      .stroke();
  rule();
  for (const [label, value] of rows) {
    const y = doc.y + 9;
    doc
      .font('text')
      .fontSize(10)
      .fillColor(MUTED)
      .text(label, left, y, { width: width / 2 });
    const labelBottom = doc.y;
    doc
      .font('strong')
      .fontSize(10)
      .fillColor(INK)
      .text(value, left + width / 2, y, { width: width / 2, align: 'right' });
    doc.y = Math.max(doc.y, labelBottom) + 9;
    rule();
  }
}

/** Pied de page centré, en bas de la page courante. */
export function drawFooter(doc: PDFKit.PDFDocument, text: string) {
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  doc
    .font('text')
    .fontSize(8)
    .fillColor(MUTED)
    .text(text, left, doc.page.height - doc.page.margins.bottom - 12, {
      width,
      align: 'center',
      lineBreak: false,
    });
}
