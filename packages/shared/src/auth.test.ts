import { describe, expect, it } from 'vitest';
import { loginSchema, passwordSchema, registerSchema } from './auth.ts';

describe('règle du mot de passe', () => {
  it.each(['abcdefg1', 'motdepasse2026'])('accepte %s', (pw) => {
    expect(passwordSchema.safeParse(pw).success).toBe(true);
  });

  it.each([
    ['trop court', 'abc1'],
    ['sans chiffre', 'motdepasse'],
  ])('refuse un mot de passe %s', (_label, pw) => {
    expect(passwordSchema.safeParse(pw).success).toBe(false);
  });
});

describe('inscription', () => {
  const valid = {
    email: '  Sophie.Bernard@Example.FR ',
    password: 'abcdefg1',
    firstName: 'Sophie',
    lastName: 'Bernard',
    acceptTerms: true,
  };

  it("normalise l'email", () => {
    expect(registerSchema.parse(valid).email).toBe('sophie.bernard@example.fr');
  });

  it("exige l'acceptation des conditions d'utilisation", () => {
    expect(registerSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false);
  });

  it('refuse un email invalide', () => {
    expect(registerSchema.safeParse({ ...valid, email: 'pas-un-email' }).success).toBe(false);
  });
});

describe('connexion', () => {
  it("n'applique pas la règle du mot de passe", () => {
    expect(loginSchema.safeParse({ email: 'a@b.fr', password: 'x' }).success).toBe(true);
  });
});
