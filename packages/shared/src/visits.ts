import { z } from 'zod';

export const VISIT_STATUSES = [
  'TO_CONFIRM',
  'CONFIRMED',
  'RESCHEDULED',
  'CANCELLED',
  'PAST',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/** Durées proposées pour une visite (maquette G / 03). */
export const VISIT_DURATIONS = [15, 20, 30] as const;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Heure invalide (HH:MM).' });

/** Réglages des visites d'un site (`PUT …/sites/:id/visit-settings`). */
export const visitSettingsSchema = z
  .object({
    isEnabled: z.boolean(),
    requiresConfirmation: z.boolean(),
    weekdays: z
      .array(z.number().int().min(1).max(7))
      .max(7)
      .transform((days) => [...new Set(days)].sort()),
    timeRanges: z
      .array(z.object({ start: time, end: time }).strict())
      .max(3)
      .refine((ranges) => ranges.every((r) => r.start < r.end), {
        error: 'Chaque plage doit finir après son début.',
      }),
    durationMinutes: z
      .number()
      .int()
      .refine((d) => (VISIT_DURATIONS as readonly number[]).includes(d), {
        error: 'Durée de 15, 20 ou 30 minutes.',
      }),
    minNoticeHours: z.number().int().min(0).max(168),
    visitorInstructions: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .refine((s) => !s.isEnabled || (s.weekdays.length > 0 && s.timeRanges.length > 0), {
    error: 'Choisissez au moins un jour et une plage horaire.',
    path: ['weekdays'],
  });
export type VisitSettingsInput = z.input<typeof visitSettingsSchema>;

export type VisitSettings = {
  isEnabled: boolean;
  requiresConfirmation: boolean;
  weekdays: number[];
  timeRanges: { start: string; end: string }[];
  durationMinutes: number;
  minNoticeHours: number;
  visitorInstructions: string | null;
};

/** Demande de visite par un visiteur connecté (`POST /public/sites/:slug/visits`). */
export const visitCreateSchema = z
  .object({
    startsAt: z.iso.datetime({ error: 'Choisissez un créneau.' }),
    unitId: z.uuid().nullable().optional(),
    message: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
export type VisitCreateInput = z.input<typeof visitCreateSchema>;

/** Autre créneau proposé par le propriétaire. */
export const visitProposeSchema = z
  .object({
    startsAt: z.iso.datetime({ error: 'Choisissez un créneau.' }),
    message: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
export type VisitProposeInput = z.input<typeof visitProposeSchema>;

/** Annulation, avec un message facultatif pour l'autre partie. */
export const visitCancelSchema = z
  .object({ message: z.string().trim().max(500).nullable().optional() })
  .strict();

/** Créneaux libres d'un site (`GET /public/sites/:slug/visit-slots`). */
export type VisitSlots = {
  durationMinutes: number;
  requiresConfirmation: boolean;
  visitorInstructions: string | null;
  slots: { startsAt: string; endsAt: string }[];
};

/** Une visite, vue par le propriétaire ou par le visiteur. */
export type Visit = {
  id: string;
  status: VisitStatus;
  startsAt: string;
  endsAt: string;
  proposedStartsAt: string | null;
  message: string | null;
  createdAt: string;
  site: { id: string; name: string; address: string; publicSlug: string };
  unit: { id: string; reference: string; areaM2: number | null; monthlyRentCents: number } | null;
  visitor: { firstName: string; lastName: string; email: string };
  companyName: string;
};
