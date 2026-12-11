import { healthResponseSchema } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';

// Tests sans base : Prisma n'est pas appelé par ces routes.
const prisma = {} as PrismaClient;

describe('GET /health', () => {
  it('répond ok quand la base répond', async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'ok', database: 'up' });
  });

  it('répond 503 quand la base est injoignable', async () => {
    const app = buildApp({
      prisma,
      pingDatabase: async () => {
        throw new Error('connexion refusée');
      },
    });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'degraded', database: 'down' });
  });
});

describe('contrôle des accès', () => {
  it("refuse de démarrer si une route n'a pas de config.access", async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    app.register(async (scope) => {
      scope.get('/oubli', async () => 'ouvert');
    });
    await expect(app.ready()).rejects.toThrow(/sans config.access/);
  });

  it('refuse des rôles de société sur une route sans :companyId', async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    app.register(async (scope) => {
      scope.get('/sites', { config: { access: ['OWNER'] } }, async () => []);
    });
    await expect(app.ready()).rejects.toThrow(/sans :companyId/);
  });

  it('répond 401 au format standard sans jeton', async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    const res = await app.inject({ method: 'GET', url: '/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Connexion requise.' } });
  });

  it('répond 404 au format standard pour une route inconnue', async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    const res = await app.inject({ method: 'GET', url: '/nulle-part' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('valide le corps des requêtes avec les schémas partagés', async () => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: 'x', password: 'court' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.details.length).toBeGreaterThan(0);
  });
});

describe('adresse du visiteur derrière les relais', () => {
  const ipOf = async (remoteAddress: string, forwardedFor?: string) => {
    const app = buildApp({ prisma, pingDatabase: async () => {} });
    app.get('/ip', { config: { access: 'public' } }, async (request) => request.ip);
    const res = await app.inject({
      method: 'GET',
      url: '/ip',
      remoteAddress,
      headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
    });
    return res.body;
  };

  it("prend l'adresse transmise par un relais du réseau privé (site Next, Traefik)", async () => {
    expect(await ipOf('172.18.0.5', '203.0.113.7')).toBe('203.0.113.7');
    expect(await ipOf('127.0.0.1', '203.0.113.7')).toBe('203.0.113.7');
  });

  it('ne croit pas un en-tête ajouté par le visiteur lui-même', async () => {
    // Le visiteur envoie une fausse adresse ; Traefik ajoute la vraie à la suite.
    expect(await ipOf('172.18.0.5', '1.2.3.4, 203.0.113.7')).toBe('203.0.113.7');
    // Sans relais : l'en-tête est ignoré.
    expect(await ipOf('198.51.100.9', '1.2.3.4')).toBe('198.51.100.9');
  });
});
