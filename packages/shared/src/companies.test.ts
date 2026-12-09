import { describe, expect, it } from 'vitest';
import { companyCreateSchema, companyUpdateSchema, invitationCreateSchema } from './companies.ts';

describe('société', () => {
  it('crée une SCI par défaut et normalise le SIRET', () => {
    expect(companyCreateSchema.parse({ name: 'ABCSCI', siret: '123 456 789 00012' })).toEqual({
      name: 'ABCSCI',
      legalForm: 'SCI',
      siret: '12345678900012',
    });
  });

  it('refuse un SIRET qui n’a pas 14 chiffres', () => {
    expect(companyCreateSchema.safeParse({ name: 'A', siret: '1234' }).success).toBe(false);
  });

  it('refuse une modification vide ou un IBAN pendant la bêta', () => {
    expect(companyUpdateSchema.safeParse({}).success).toBe(false);
    expect(companyUpdateSchema.safeParse({ iban: 'FR7630006000011234567890189' }).success).toBe(
      false,
    );
  });
});

describe('invitation', () => {
  it('accepte les trois rôles de société, pas le locataire', () => {
    for (const role of ['OWNER', 'MANAGER', 'PARTNER']) {
      expect(invitationCreateSchema.safeParse({ email: 'a@b.fr', role }).success).toBe(true);
    }
    expect(invitationCreateSchema.safeParse({ email: 'a@b.fr', role: 'TENANT' }).success).toBe(
      false,
    );
  });
});
