import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.ts';

describe('healthResponseSchema', () => {
  it('accepte une réponse valide', () => {
    expect(healthResponseSchema.parse({ status: 'ok', database: 'up' })).toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('refuse un statut inconnu', () => {
    expect(() => healthResponseSchema.parse({ status: 'ko', database: 'up' })).toThrow();
  });
});
