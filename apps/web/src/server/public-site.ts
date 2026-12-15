import 'server-only';
import type { Page, PublicSite, PublicUnit } from '@loumybox/shared';
import { apiUrl } from '@/server/session';

/**
 * Site publié et ses box libres, lus par le serveur Next (page rendue côté serveur, lisible par
 * les moteurs de recherche). Toujours à jour : un box loué disparaît aussitôt. null : pas de
 * site publié à cette adresse.
 */
export async function loadPublicSite(slug: string) {
  const base = `${apiUrl()}/public/sites/${encodeURIComponent(slug)}`;
  const [site, units] = await Promise.all([
    fetch(base, { cache: 'no-store' }),
    fetch(`${base}/units`, { cache: 'no-store' }),
  ]);
  if (site.status === 404) return null;
  if (!site.ok || !units.ok) throw new Error(`API : ${site.status} / ${units.status}`);
  return {
    site: (await site.json()) as PublicSite,
    units: ((await units.json()) as Page<PublicUnit>).items,
  };
}

/** Adresse du site public, pour les liens absolus (plan du site, robots.txt). */
export const publicOrigin = () =>
  (process.env.PUBLIC_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');

export type PublishedSite = {
  publicSlug: string;
  name: string;
  address: string;
  updatedAt: string;
};

/** Sites publiés, pour l'accueil et le plan du site. */
export async function loadPublishedSites() {
  const res = await fetch(`${apiUrl()}/public/sites`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`API : ${res.status}`);
  return ((await res.json()) as Page<PublishedSite>).items;
}
