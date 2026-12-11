import { describe, expect, it } from 'vitest';
import { onboardingStep } from './step.ts';

describe('onboardingStep', () => {
  it('reprend au premier site tant qu’il n’y en a pas', () => {
    expect(onboardingStep({ sites: 0, units: 0, onboardedAt: null })).toBe('SITE');
  });
  it('reprend aux box une fois le site créé', () => {
    expect(onboardingStep({ sites: 1, units: 0, onboardedAt: null })).toBe('UNITS');
  });
  it('reprend aux associés une fois les box ajoutés', () => {
    expect(onboardingStep({ sites: 1, units: 13, onboardedAt: null })).toBe('PARTNERS');
  });
  it('est finie dès qu’elle est terminée, même sans box', () => {
    expect(onboardingStep({ sites: 0, units: 0, onboardedAt: new Date() })).toBe('DONE');
  });
});
