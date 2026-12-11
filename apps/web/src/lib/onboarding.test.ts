import type { Onboarding } from '@loumybox/shared';
import { describe, expect, it } from 'vitest';
import {
  importLabel,
  isDone,
  previewSummary,
  resumeView,
  stepLabel,
  stepSummary,
  unfinishedCompany,
} from './onboarding';

const state = (over: Partial<Onboarding> = {}): Onboarding => ({
  step: 'UNITS',
  completedAt: null,
  company: { id: 'c1', name: 'ABCSCI', legalForm: 'SCI', siret: null },
  site: {
    id: 's1',
    name: 'Les Box du Moulin',
    address: '12 chemin du Moulin',
    rentalMode: 'DIRECT',
  },
  unitCount: 0,
  invitations: [],
  ...over,
});

describe('reprise', () => {
  it('commence par la société quand il n’y en a pas', () => {
    expect(resumeView(null)).toBe('COMPANY');
    expect(isDone('COMPANY', 'COMPANY')).toBe(false);
  });
  it('reprend à l’étape donnée par l’API, les précédentes sont faites', () => {
    expect(resumeView(state())).toBe('UNITS');
    expect(isDone('COMPANY', 'UNITS')).toBe(true);
    expect(isDone('SITE', 'UNITS')).toBe(true);
    expect(isDone('UNITS', 'UNITS')).toBe(false);
    expect(isDone('PARTNERS', 'DONE')).toBe(true);
  });
  it('choisit la société du propriétaire à finir', () => {
    expect(
      unfinishedCompany([
        { id: 'a', name: 'A', role: 'PARTNER', onboardedAt: null },
        { id: 'b', name: 'B', role: 'OWNER', onboardedAt: '2026-12-11T10:00:00.000Z' },
        { id: 'c', name: 'C', role: 'OWNER', onboardedAt: null },
      ])?.id,
    ).toBe('c');
    expect(unfinishedCompany([{ id: 'a', name: 'A', role: 'MANAGER', onboardedAt: null }])).toBe(
      null,
    );
  });
});

describe('textes', () => {
  it('indicateur d’étapes', () => {
    expect(stepLabel('UNITS')).toBe('Étape 3 sur 4 · Vos box');
  });
  it('résumés de la colonne de gauche', () => {
    expect(stepSummary('COMPANY', null)).toBe('Nom, forme, SIRET');
    expect(stepSummary('COMPANY', state())).toBe('ABCSCI · SCI');
    expect(stepSummary('SITE', state())).toBe('Les Box du Moulin · location directe');
    expect(stepSummary('UNITS', state())).toBe('Import Excel ou saisie à la main');
    expect(stepSummary('UNITS', state({ unitCount: 13 }))).toBe('13 box');
    const invitation = { id: 'i', email: 'a@b.fr', role: 'PARTNER' as const, expiresAt: '' };
    expect(stepSummary('PARTNERS', state({ invitations: [invitation] }))).toBe(
      '1 invitation envoyée',
    );
  });
  it('aperçu de l’import', () => {
    const unit = { line: 2, reference: 'A01', areaM2: 4, monthlyRentCents: 5500, depositCents: 0 };
    expect(
      previewSummary({
        columns: ['Référence', 'Surface', 'Loyer'],
        units: Array(12).fill(unit),
        errors: [{ line: 3, message: 'Loyer manquant.' }],
      }),
    ).toBe('13 lignes · 3 colonnes reconnues : référence, surface, loyer');
    expect(importLabel(13)).toBe('Importer les 13 box');
    expect(importLabel(1)).toBe('Importer le box');
  });
});
