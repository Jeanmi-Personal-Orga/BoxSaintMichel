const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Type à annoncer à l'API pour un fichier d'import, d'après son extension : sous Windows, un
 * CSV arrive souvent comme « application/vnd.ms-excel », que l'API refuserait.
 * Renvoie null pour un fichier qui n'est ni .xlsx ni .csv.
 */
export function importContentType(fileName: string): string | null {
  const ext = fileName.toLowerCase().split('.').pop();
  if (ext === 'xlsx') return XLSX;
  if (ext === 'csv') return 'text/csv';
  return null;
}

/** « 38 box importés, 2 lignes ignorées. » (charte éditoriale) */
export function importSummary(created: number, ignored: number) {
  const boxes = `${created} box importé${created > 1 ? 's' : ''}`;
  if (ignored === 0) return `${boxes}.`;
  return `${boxes}, ${ignored} ligne${ignored > 1 ? 's' : ''} ignorée${ignored > 1 ? 's' : ''}.`;
}
