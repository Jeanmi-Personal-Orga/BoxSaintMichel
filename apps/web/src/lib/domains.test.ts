import { describe, expect, it } from 'vitest';
import { areaOf, originsFrom, route } from './domains';

const origins = { public: 'https://loumybox.fr', app: 'https://app.loumybox.fr' };
const PUB = 'loumybox.fr';
const APP = 'app.loumybox.fr';

describe('W22 : un domaine pour le public, un pour la gestion', () => {
  it('sans PUBLIC_ORIGIN ni APP_ORIGIN, un seul domaine (développement, tests)', () => {
    expect(originsFrom({})).toBeNull();
    expect(originsFrom({ PUBLIC_ORIGIN: 'https://loumybox.fr' })).toBeNull();
    expect(
      originsFrom({ PUBLIC_ORIGIN: 'https://loumybox.fr/', APP_ORIGIN: 'https://app.loumybox.fr' }),
    ).toEqual(origins);
  });

  it('range chaque page sur son domaine', () => {
    expect(areaOf('/')).toBe('public');
    expect(areaOf('/sites/saint-michel')).toBe('public');
    expect(areaOf('/sites/saint-michel/demande')).toBe('public');
    expect(areaOf('/location-box/la-rochelle')).toBe('public');
    expect(areaOf('/espace')).toBe('public');
    expect(areaOf('/espace/bail/l1')).toBe('public');
    expect(areaOf('/invitation-locataire/jeton')).toBe('public');
    expect(areaOf('/gestion/abc/sites')).toBe('app');
    expect(areaOf('/gestion/prise-en-main')).toBe('app');
    expect(areaOf('/invitations/jeton')).toBe('app');
    // Pages communes : connexion, compte, aiguillage selon le rôle, relais de l'API.
    for (const p of [
      '/gestion',
      '/connexion',
      '/inscription',
      '/mot-de-passe-oublie',
      '/mot-de-passe/j',
      '/email/j',
      '/api/proxy/me',
      '/icon.svg',
    ])
      expect(areaOf(p)).toBe('both');
  });

  it("sur loumybox.fr, l'espace de gestion part vers app.loumybox.fr, avec la page demandée", () => {
    expect(route(origins, PUB, '/gestion/abc/paiements', '?statut=retard')).toEqual({
      kind: 'redirect',
      to: 'https://app.loumybox.fr/gestion/abc/paiements?statut=retard',
    });
    expect(route(origins, PUB, '/invitations/jeton')).toMatchObject({ kind: 'redirect' });
  });

  it('sur loumybox.fr, le site public est servi et indexable', () => {
    for (const p of [
      '/',
      '/sites/saint-michel',
      '/connexion',
      '/gestion',
      '/espace',
      '/sitemap.xml',
      '/robots.txt',
    ])
      expect(route(origins, PUB, p)).toEqual({ kind: 'next', noindex: false });
  });

  it('sur app.loumybox.fr, tout est servi avec noindex, et les pages publiques repartent sur loumybox.fr', () => {
    for (const p of [
      '/',
      '/connexion',
      '/gestion',
      '/gestion/abc',
      '/invitations/j',
      '/api/proxy/me',
    ])
      expect(route(origins, APP, p)).toEqual({ kind: 'next', noindex: true });
    expect(route(origins, APP, '/sites/saint-michel', '?visite=1')).toEqual({
      kind: 'redirect',
      to: 'https://loumybox.fr/sites/saint-michel?visite=1',
    });
    expect(route(origins, APP, '/espace/documents')).toMatchObject({ kind: 'redirect' });
  });

  it('app.loumybox.fr a son propre robots.txt (« Disallow: / ») et pas de plan du site', () => {
    expect(route(origins, APP, '/robots.txt')).toEqual({ kind: 'robots-app' });
    expect(route(origins, APP, '/sitemap.xml')).toEqual({ kind: 'not-found' });
  });

  it('www.loumybox.fr renvoie vers loumybox.fr', () => {
    expect(route(origins, 'www.loumybox.fr', '/sites/x')).toEqual({
      kind: 'redirect',
      to: 'https://loumybox.fr/sites/x',
    });
  });

  it('en local, app.localhost:3000 joue le rôle de app.loumybox.fr', () => {
    const local = { public: 'http://localhost:3000', app: 'http://app.localhost:3000' };
    expect(route(local, 'localhost:3000', '/gestion/abc')).toEqual({
      kind: 'redirect',
      to: 'http://app.localhost:3000/gestion/abc',
    });
    expect(route(local, 'app.localhost:3000', '/gestion/abc')).toEqual({
      kind: 'next',
      noindex: true,
    });
  });
});
