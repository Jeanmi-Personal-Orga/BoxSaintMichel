import { z } from 'zod';

// Emails rangés (W12) : reçus sur l'adresse de la société, envoyés aux locataires.

export const EMAIL_DIRECTIONS = ['IN', 'OUT'] as const;
export type EmailDirection = (typeof EMAIL_DIRECTIONS)[number];

const flag = z.enum(['true', 'false']).transform((v) => v === 'true');

/** Pièces jointes d'un email reçu : 10 au plus, 25 Mo pour tout l'email (limite courante). */
export const INBOUND_MAX_ATTACHMENTS = 10;
export const INBOUND_MAX_BYTES = 25 * 1024 * 1024;

/** Filtres de `GET /companies/:id/emails`. `unfiled` : ni box ni locataire. */
export const emailListQuerySchema = z
  .object({
    direction: z.enum(EMAIL_DIRECTIONS).optional(),
    siteId: z.uuid().optional(),
    unitId: z.uuid().optional(),
    tenantId: z.uuid().optional(),
    unfiled: flag.optional(),
    q: z.string().trim().min(1).max(100).optional(),
    cursor: z.uuid().optional(),
  })
  .strict();
export type EmailListQuery = z.input<typeof emailListQuerySchema>;

/** Ranger à la main : box et locataire, `null` pour retirer. */
export const emailFileSchema = z
  .object({ unitId: z.uuid().nullable(), tenantId: z.uuid().nullable() })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Aucune modification.' });
export type EmailFileInput = z.input<typeof emailFileSchema>;

/** Écrire à un locataire depuis l'adresse de la société. */
export const emailSendSchema = z
  .object({
    tenantId: z.uuid({ error: 'Choisissez le locataire.' }),
    unitId: z.uuid().nullable().optional(),
    subject: z.string().trim().min(1, { error: 'Indiquez un objet.' }).max(150),
    body: z.string().trim().min(1, { error: 'Écrivez votre message.' }).max(10000),
    /** Réponse à un email reçu : rangé au même endroit. */
    replyToId: z.uuid().optional(),
  })
  .strict();
export type EmailSendInput = z.input<typeof emailSendSchema>;

/**
 * Email reçu par le service d'envoi (`POST /webhooks/inbound-email`). Format volontairement
 * simple : le service d'emails choisi en production y est adapté par un petit relais.
 */
export const inboundEmailSchema = z
  .object({
    /** Message-ID de l'email : une seconde livraison du même message est ignorée. */
    messageId: z.string().trim().min(1).max(500).optional(),
    from: z.string().trim().min(3).max(320),
    to: z.array(z.string().trim().min(3).max(320)).min(1).max(50),
    subject: z.string().max(500).default(''),
    text: z.string().max(200_000).default(''),
    /**
     * Pièces jointes, le contenu en base64 (W18). Les PDF et les photos de 10 Mo au plus sont
     * conservés ; les autres sont notés par leur nom, sans être gardés.
     */
    attachments: z
      .array(
        z
          .object({
            filename: z.string().trim().max(255).default(''),
            contentType: z.string().max(255).optional(),
            content: z.base64({ error: 'Pièce jointe illisible (base64 attendu).' }),
          })
          .strict(),
      )
      .max(INBOUND_MAX_ATTACHMENTS)
      .default([]),
  })
  .strict();
export type InboundEmailInput = z.input<typeof inboundEmailSchema>;

type Filed = {
  unit: { id: string; reference: string; site: { id: string; name: string } } | null;
  tenant: { id: string; firstName: string; lastName: string } | null;
};

/** Ligne de la liste. */
export type CompanyEmail = Filed & {
  id: string;
  direction: EmailDirection;
  fromAddress: string;
  toAddress: string;
  subject: string;
  /** Début du texte, sur une ligne. */
  excerpt: string;
  receivedAt: string;
  /** Pièces jointes conservées. */
  attachmentCount: number;
};

/** Pièce jointe conservée : un document de la société, téléchargé par sa route. */
export type EmailAttachment = {
  id: string;
  fileName: string | null;
  mimeType: string;
  sizeBytes: number;
};

export type CompanyEmailDetail = CompanyEmail & {
  bodyText: string;
  attachments: EmailAttachment[];
  /** Pièces jointes non conservées (format non pris en charge, trop lourdes). */
  droppedAttachments: string[];
};

/** Coffre-fort : documents et emails par société, site et box. */
export type Vault = {
  inboundEmail: string | null;
  company: { documents: number };
  sites: {
    id: string;
    name: string;
    documents: number;
    emails: number;
    units: {
      id: string;
      reference: string;
      status: 'FREE' | 'PENDING' | 'OCCUPIED';
      tenantName: string | null;
      documents: number;
      emails: number;
    }[];
  }[];
  /** Emails rangés nulle part : à ranger à la main. */
  unfiledEmails: number;
};
