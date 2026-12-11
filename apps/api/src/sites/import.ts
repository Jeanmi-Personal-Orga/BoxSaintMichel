import { type UnitCreateInput, unitCreateSchema } from '@loumybox/shared';
import { readSheet } from 'read-excel-file/node';
import { AppError } from '../errors.ts';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const CSV_TYPES = ['text/csv', 'application/csv'];
export const MAX_IMPORT_ROWS = 1000;

type Cell = string | number | boolean | Date | null | undefined;
export type ImportRow = { line: number; unit: UnitCreateInput };
export type ImportError = { line: number; reference?: string; message: string };

const COLUMNS = {
  reference: ['reference', 'ref', 'box', 'numero', 'numerodubox', 'referencedubox'],
  areaM2: ['surface'],
  monthlyRent: ['loyer', 'prix'],
  deposit: ['depot', 'caution'],
  planX: ['positionx', 'x'],
  planY: ['positiony', 'y'],
} as const;
type Column = keyof typeof COLUMNS;

/** « Dépôt de garantie (€) » → « depotdegarantie » : accents, unités et ponctuation ignorés. */
const normalizeHeader = (h: Cell) =>
  String(h ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');

function findColumns(header: Cell[]): Partial<Record<Column, number>> {
  const found: Partial<Record<Column, number>> = {};
  header.forEach((cell, index) => {
    const h = normalizeHeader(cell);
    for (const [column, names] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
      const matches =
        column === 'planX' || column === 'planY' || column === 'reference'
          ? names.includes(h)
          : names.some((n) => h.startsWith(n));
      if (matches && found[column] === undefined) found[column] = index;
    }
  });
  return found;
}

/** « 1 250,50 € », « 6 m² », 85 → nombre ; null si vide ; NaN si illisible. */
export function parseNumber(cell: Cell): number | null {
  if (cell === null || cell === undefined || cell === '') return null;
  if (typeof cell === 'number') return cell;
  const text = String(cell)
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/€|eur|m²|m2/gi, '')
    .replace(',', '.');
  return text === '' ? null : Number(text);
}

// ─── CSV ───────────────────────────────────────────────────────────────────────

/** Excel en français enregistre ses CSV en Windows-1252, avec des points-virgules. */
function decodeText(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function parseCsv(buffer: Buffer): string[][] {
  const text = decodeText(buffer);
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [';', ',', '\t'].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// ─── Lecture du fichier ────────────────────────────────────────────────────────

const invalidFile = (message: string) => new AppError(400, 'IMPORT_INVALID_FILE', message);

async function readRows(buffer: Buffer, contentType: string): Promise<Cell[][]> {
  if (contentType === XLSX_TYPE) {
    try {
      return (await readSheet(buffer)) as Cell[][];
    } catch {
      throw invalidFile(
        'Ce fichier Excel est illisible. Enregistrez-le au format .xlsx et réessayez.',
      );
    }
  }
  return parseCsv(buffer);
}

/**
 * Lit un fichier d'import de box (Excel .xlsx ou CSV). Première ligne : en-têtes, dont
 * « Référence » et « Loyer » obligatoires ; « Surface », « Dépôt », « Position X/Y » facultatifs.
 * Montants en euros dans le fichier, en centimes dans le résultat.
 */
export async function readUnitsFile(
  buffer: Buffer,
  contentType: string,
): Promise<{ rows: ImportRow[]; errors: ImportError[]; columns: string[] }> {
  const [header, ...lines] = await readRows(buffer, contentType);
  if (!header) throw invalidFile('Le fichier est vide.');
  const columns = findColumns(header);
  if (columns.reference === undefined || columns.monthlyRent === undefined) {
    throw invalidFile(
      'Colonnes obligatoires introuvables : « Référence » et « Loyer ». Colonnes facultatives : « Surface », « Dépôt », « Position X », « Position Y ».',
    );
  }
  if (lines.length > MAX_IMPORT_ROWS) {
    throw invalidFile(
      `Le fichier dépasse ${MAX_IMPORT_ROWS} lignes. Découpez-le en plusieurs fichiers.`,
    );
  }

  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  const seen = new Map<string, number>();
  const at = (cells: Cell[], column: Column) =>
    columns[column] === undefined ? undefined : cells[columns[column]!];

  lines.forEach((cells, index) => {
    const line = index + 2; // ligne 1 : en-têtes
    if (cells.every((c) => c === null || c === undefined || String(c).trim() === '')) return;
    const reference = String(at(cells, 'reference') ?? '').trim();
    const fail = (message: string) =>
      errors.push({ line, ...(reference ? { reference } : {}), message });

    if (!reference) return void fail('Référence manquante.');
    const duplicateOf = seen.get(reference.toLowerCase());
    if (duplicateOf)
      return void fail(`Référence ${reference} en double (déjà ligne ${duplicateOf}).`);
    seen.set(reference.toLowerCase(), line);

    const numbers = {
      areaM2: parseNumber(at(cells, 'areaM2')),
      rent: parseNumber(at(cells, 'monthlyRent')),
      deposit: parseNumber(at(cells, 'deposit')),
      planX: parseNumber(at(cells, 'planX')),
      planY: parseNumber(at(cells, 'planY')),
    };
    const unreadable = Object.entries(numbers).find(([, v]) => Number.isNaN(v));
    if (unreadable) {
      const labels = {
        areaM2: 'Surface',
        rent: 'Loyer',
        deposit: 'Dépôt',
        planX: 'Position X',
        planY: 'Position Y',
      };
      return void fail(`${labels[unreadable[0] as keyof typeof labels]} illisible.`);
    }
    if (numbers.rent === null) return void fail('Loyer manquant.');

    const parsed = unitCreateSchema.safeParse({
      reference,
      areaM2: numbers.areaM2,
      monthlyRentCents: Math.round(numbers.rent * 100),
      depositCents: numbers.deposit === null ? 0 : Math.round(numbers.deposit * 100),
      planX: numbers.planX,
      planY: numbers.planY,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      const field =
        {
          reference: 'Référence',
          areaM2: 'Surface',
          monthlyRentCents: 'Loyer',
          depositCents: 'Dépôt',
          planX: 'Position X',
          planY: 'Position Y',
        }[String(issue.path[0])] ?? 'Valeur';
      return void fail(`${field} invalide.`);
    }
    rows.push({ line, unit: parsed.data });
  });
  return { rows, errors, columns: recognizedColumns(columns) };
}

const COLUMN_LABELS: Record<Column, string> = {
  reference: 'Référence',
  areaM2: 'Surface',
  monthlyRent: 'Loyer',
  deposit: 'Dépôt',
  planX: 'Position X',
  planY: 'Position Y',
};

/** Colonnes reconnues, dans l'ordre du fichier : « Référence, Surface, Loyer ». */
function recognizedColumns(found: Partial<Record<Column, number>>): string[] {
  return (Object.entries(found) as [Column, number][])
    .sort((a, b) => a[1] - b[1])
    .map(([column]) => COLUMN_LABELS[column]);
}
