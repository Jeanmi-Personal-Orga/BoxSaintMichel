import type { MetadataRoute } from 'next';
import { publicOrigin } from '@/server/public-site';

/**
 * robots.txt de loumybox.fr : le site public est indexé, pas les pages de compte. Celui de
 * app.loumybox.fr (« Disallow: / ») est servi par le middleware.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/connexion',
        '/inscription',
        '/mot-de-passe',
        '/email/',
        '/espace',
        '/gestion',
        '/invitations/',
        '/invitation-locataire/',
        '/sites/*/demande',
      ],
    },
    sitemap: `${publicOrigin()}/sitemap.xml`,
  };
}
