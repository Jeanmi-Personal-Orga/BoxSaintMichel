import { healthResponseSchema } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';

describe('GET /health', () => {
  it('répond ok quand la base répond', async () => {
    const app = buildApp({ pingDatabase: async () => {} });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'ok', database: 'up' });
  });

  it('répond 503 quand la base est injoignable', async () => {
    const app = buildApp({
      pingDatabase: async () => {
        throw new Error('connexion refusée');
      },
    });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'degraded', database: 'down' });
  });
});
