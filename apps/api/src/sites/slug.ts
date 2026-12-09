/** « Les Box du Moulin » → « les-box-du-moulin ». */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'site';
}

/** Premier slug libre : « nom », puis « nom-2 », « nom-3 »… */
export async function uniqueSlug(name: string, isTaken: (slug: string) => Promise<boolean>) {
  const base = slugify(name);
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!(await isTaken(candidate))) return candidate;
  }
}
