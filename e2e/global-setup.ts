/**
 * En développement, le site compile chaque page à sa première visite : on les visite toutes
 * une fois avant les parcours, pour que les attentes mesurent l'app et non la compilation.
 */
const ROUTES = [
  '/connexion',
  '/inscription',
  '/gestion',
  '/gestion/prise-en-main',
  '/gestion/x',
  '/gestion/x/sites',
  '/gestion/x/sites/x',
  '/gestion/x/box/x',
  '/gestion/x/demandes',
  '/gestion/x/paiements',
  '/gestion/x/locataires',
  '/gestion/x/locataires/x',
  '/gestion/x/documents',
  '/gestion/x/compte',
  '/sites/x',
  '/sites/x/demande',
  '/espace',
  '/espace/bail/x',
  '/espace/demandes/x/pieces',
  '/espace/paiements',
  '/espace/documents',
  '/invitation-locataire/x',
];

export default async function globalSetup() {
  const base = process.env.E2E_WEB_URL ?? 'http://localhost:3000';
  for (const route of ROUTES) {
    // Une seule à la fois : le serveur de développement compile une page après l'autre.
    await fetch(`${base}${route}`, { redirect: 'manual' }).catch(() => undefined);
  }
}
