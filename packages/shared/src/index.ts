import { z } from 'zod';

// Messages de validation en français partout (API, site, app) ; les formulaires gardent leurs
// textes de la charte éditoriale, ceux-ci servent de repli.
z.config(z.locales.fr());

export * from './auth.ts';
export * from './companies.ts';
export * from './constants.ts';
export * from './errors.ts';
export * from './health.ts';
export * from './sites.ts';
export * from './tenants.ts';
export * from './theme.ts';
export * from './leases.ts';
export * from './documents.ts';
export * from './payments.ts';
export * from './dashboard.ts';
export * from './onboarding.ts';
export * from './visits.ts';
export * from './portal.ts';
export * from './emails.ts';
