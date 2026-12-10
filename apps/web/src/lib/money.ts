/**
 * Montant saisi en euros → centimes. Accepte « 85 », « 85,5 », « 85.50 », « 1 234,56 € ».
 * Renvoie null si la saisie n'est pas un montant positif avec au plus deux décimales.
 */
export function parseEuros(input: string): number | null {
  const cleaned = input.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/** Centimes → saisie en euros, sans symbole : 8550 → « 85,50 », 8500 → « 85 ». */
export const centsToInput = (cents: number) =>
  cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');

/** Surface saisie (« 6 », « 6,5 ») → nombre, ou null si vide ; undefined si invalide. */
export function parseArea(input: string): number | null | undefined {
  const cleaned = input.replace(/[\sm²]/g, '').replace(',', '.');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned) || Number(cleaned) <= 0) return undefined;
  return Number(cleaned);
}
