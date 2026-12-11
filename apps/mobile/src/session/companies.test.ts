import { describe, expect, it } from 'vitest';
import { pickCompany } from './companies';
import { validateLogin } from './login';

const companies = [
  { id: 'c1', name: 'ABCSCI', role: 'OWNER' as const, onboardedAt: null },
  { id: 'c2', name: 'CFVSCI', role: 'PARTNER' as const, onboardedAt: null },
];

describe('pickCompany', () => {
  it('reprend la société choisie la dernière fois', () => {
    expect(pickCompany(companies, 'c2')?.id).toBe('c2');
  });
  it('prend la première si la société gardée n’est plus accessible', () => {
    expect(pickCompany(companies, 'partie')?.id).toBe('c1');
    expect(pickCompany(companies, null)?.id).toBe('c1');
  });
  it('aucune société', () => {
    expect(pickCompany([], 'c1')).toBeNull();
  });
});

describe('validateLogin', () => {
  it('demande les champs vides, avec les textes de la charte', () => {
    expect(validateLogin(' ', '')).toEqual({
      email: 'Indiquez votre adresse email.',
      password: 'Indiquez votre mot de passe.',
    });
  });
  it('signale une adresse incomplète', () => {
    expect(validateLogin('sophie@', 'x').email).toBe(
      'Cette adresse email semble incomplète. Vérifiez-la.',
    );
  });
  it('accepte une adresse avec majuscules et espaces', () => {
    expect(validateLogin('  Sophie@Exemple.FR ', 'x')).toEqual({});
  });
});
