import type { MetadataRoute } from 'next';
import { loadPublishedSites, publicOrigin } from '@/server/public-site';

// Lu à chaque demande : un site publié ou retiré apparaît aussitôt (et l'API n'est pas
// joignable pendant la construction de l'image).
export const dynamic = 'force-dynamic';

/** Plan du site de loumybox.fr : l'accueil et les fiches des sites publiés. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicOrigin();
  const sites = await loadPublishedSites();
  return [
    { url: `${origin}/`, changeFrequency: 'weekly', priority: 1 },
    ...sites.map((s) => ({
      url: `${origin}/sites/${encodeURIComponent(s.publicSlug)}`,
      lastModified: s.updatedAt,
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
  ];
}
