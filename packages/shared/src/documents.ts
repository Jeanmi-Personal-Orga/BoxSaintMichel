import { z } from 'zod';

export const DOCUMENT_TYPES = [
  'LEASE',
  'INVENTORY',
  'ID_DOCUMENT',
  'RECEIPT',
  'PHOTO',
  'OTHER',
  'BANK_DETAILS',
  'PROOF_OF_ADDRESS',
  'INSURANCE_CERTIFICATE',
  'KBIS',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/**
 * Pièces personnelles : stockées chiffrées (AES-256, charte technique) et réservées au
 * propriétaire et au gestionnaire (spécification : les pièces d'identité n'apparaissent pas
 * pour l'associé). Le justificatif de domicile suit la même règle : il donne l'adresse d'un particulier.
 */
export const SENSITIVE_DOCUMENT_TYPES = [
  'ID_DOCUMENT',
  'BANK_DETAILS',
  'PROOF_OF_ADDRESS',
] as const satisfies readonly DocumentType[];

export const isSensitiveDocumentType = (type: DocumentType) =>
  (SENSITIVE_DOCUMENT_TYPES as readonly DocumentType[]).includes(type);

/**
 * Types envoyés depuis l'espace propriétaire. Les quittances sont produites par l'API
 * (blocs paiements) ; aucun RIB n'est collecté pendant la bêta.
 */
export const UPLOADABLE_DOCUMENT_TYPES = DOCUMENT_TYPES.filter(
  (t) => t !== 'RECEIPT' && t !== 'BANK_DETAILS',
) as Exclude<DocumentType, 'RECEIPT' | 'BANK_DETAILS'>[];

/** PDF ou image, 10 Mo au plus (charte technique). */
export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type DocumentMimeType = (typeof DOCUMENT_MIME_TYPES)[number];
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  LEASE: 'Bail',
  INVENTORY: 'État des lieux',
  ID_DOCUMENT: 'Pièce d’identité',
  RECEIPT: 'Quittance',
  PHOTO: 'Photo',
  OTHER: 'Autre document',
  BANK_DETAILS: 'RIB',
  PROOF_OF_ADDRESS: 'Justificatif de domicile',
  INSURANCE_CERTIFICATE: 'Attestation d’assurance',
  KBIS: 'Extrait Kbis',
};

const attachments = {
  siteId: z.uuid().optional(),
  unitId: z.uuid().optional(),
  leaseId: z.uuid().optional(),
  tenantId: z.uuid().optional(),
};

/**
 * Envoi d'un fichier : le corps de la requête est le fichier lui-même (Content-Type du fichier),
 * le type et le rattachement passent dans l'adresse. Sans rattachement, le document est celui
 * de la société.
 */
export const documentUploadQuerySchema = z
  .object({ type: z.enum(UPLOADABLE_DOCUMENT_TYPES), ...attachments })
  .strict();
export type DocumentUploadQuery = z.input<typeof documentUploadQuerySchema>;

export const documentListQuerySchema = z
  .object({ type: z.enum(DOCUMENT_TYPES).optional(), ...attachments })
  .strict();
export type DocumentListQuery = z.input<typeof documentListQuerySchema>;

/** Document tel que la liste de l'API le renvoie (jamais le fichier ni sa clé). */
export type CompanyDocument = {
  id: string;
  type: DocumentType;
  mimeType: string;
  sizeBytes: number;
  siteId: string | null;
  unitId: string | null;
  leaseId: string | null;
  tenantId: string | null;
  applicationId: string | null;
  /** Pièce jointe d'un email reçu (W18), avec le nom du fichier envoyé. */
  emailMessageId: string | null;
  fileName: string | null;
  reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED' | null;
  validUntil: string | null;
  deleteAfter: string | null;
  uploadedById: string | null;
  createdAt: string;
};

// ─── Pièces du candidat (W9) ─────────────────────────────────────────────────

/** Pièces qu'un candidat peut déposer. Le RIB attend la phase 3 : aucune donnée bancaire en bêta. */
export const CANDIDATE_DOCUMENT_TYPES = [
  'ID_DOCUMENT',
  'PROOF_OF_ADDRESS',
  'INSURANCE_CERTIFICATE',
  'KBIS',
] as const;
export type CandidateDocumentType = (typeof CANDIDATE_DOCUMENT_TYPES)[number];

/** Pièces que le propriétaire choisit de demander ; la pièce d'identité l'est toujours. */
export const OPTIONAL_REQUIREMENT_TYPES = [
  'PROOF_OF_ADDRESS',
  'INSURANCE_CERTIFICATE',
  'KBIS',
] as const;

/** Une pièce demandée par un site : exigée avant la décision, ou attendue avant l'entrée. */
export type DocumentRequirement = { type: CandidateDocumentType; isRequired: boolean };

export const documentRequirementsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            type: z.enum([...OPTIONAL_REQUIREMENT_TYPES, 'BANK_DETAILS'], {
              error: 'Type de pièce inconnu.',
            }),
            isRequired: z.boolean(),
          })
          .strict(),
      )
      .max(OPTIONAL_REQUIREMENT_TYPES.length + 1),
  })
  .strict();
export type DocumentRequirementsInput = z.infer<typeof documentRequirementsSchema>;

/** Dépôt d'une pièce par le candidat : le corps est le fichier, le reste passe dans l'adresse. */
export const candidateDocumentQuerySchema = z
  .object({
    type: z.enum(CANDIDATE_DOCUMENT_TYPES, { error: 'Type de pièce inconnu.' }),
    /** Fin de validité de la pièce (AAAA-MM-JJ) : exigée pour une pièce d'identité. */
    validUntil: z.iso.date({ error: 'Date de validité invalide.' }).optional(),
    /** « J'accepte que ces documents soient transmis au propriétaire » : exigé au premier dépôt. */
    consent: z.literal('1').optional(),
  })
  .strict();
export type CandidateDocumentQuery = z.input<typeof candidateDocumentQuerySchema>;

// ─── Documents déposés par le locataire (W17) ────────────────────────────────

/** Ce que le locataire dépose depuis son espace : son attestation d'assurance, ou un autre document. */
export const TENANT_DOCUMENT_TYPES = ['INSURANCE_CERTIFICATE', 'OTHER'] as const;
export type TenantDocumentType = (typeof TENANT_DOCUMENT_TYPES)[number];

/** Dépôt d'un document par le locataire : le corps est le fichier, le reste passe dans l'adresse. */
export const tenantDocumentQuerySchema = z
  .object({
    leaseId: z.uuid({ error: 'Choisissez le box concerné.' }),
    type: z.enum(TENANT_DOCUMENT_TYPES, { error: 'Type de document inconnu.' }),
    /** Fin de validité (AAAA-MM-JJ) : exigée pour une attestation d'assurance. */
    validUntil: z.iso.date({ error: 'Date de validité invalide.' }).optional(),
  })
  .strict();
export type TenantDocumentQuery = z.input<typeof tenantDocumentQuerySchema>;

/** Refus d'un document déposé par le locataire, avec un mot facultatif pour lui. */
export const documentRejectSchema = z
  .object({ message: z.string().trim().max(500).optional() })
  .strict();
export type DocumentRejectInput = z.input<typeof documentRejectSchema>;

export const DOCUMENT_REQUEST_REASONS = [
  'ILLEGIBLE',
  'EXPIRED',
  'WRONG_DOCUMENT',
  'OTHER',
] as const;
export type DocumentRequestReason = (typeof DOCUMENT_REQUEST_REASONS)[number];
export const DOCUMENT_REQUEST_REASON_LABELS: Record<DocumentRequestReason, string> = {
  ILLEGIBLE: 'Illisible',
  EXPIRED: 'Expirée',
  WRONG_DOCUMENT: 'Mauvais document',
  OTHER: 'Autre motif',
};

/** Pièce redemandée par le propriétaire (`POST …/applications/:id/document-requests`). */
export const documentRequestSchema = z
  .object({
    documentType: z.enum(CANDIDATE_DOCUMENT_TYPES, { error: 'Choisissez la pièce.' }),
    reason: z.enum(DOCUMENT_REQUEST_REASONS, { error: 'Choisissez le motif.' }),
    message: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
export type DocumentRequestInput = z.input<typeof documentRequestSchema>;

/** Une pièce déposée, vue par le candidat. */
export type CandidateDocument = {
  id: string;
  type: CandidateDocumentType;
  reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED';
  validUntil: string | null;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

/** Une pièce redemandée, ouverte jusqu'à `dueAt`. */
export type CandidateDocumentRequest = {
  id: string;
  documentType: CandidateDocumentType;
  reason: DocumentRequestReason;
  message: string | null;
  dueAt: string;
  status: 'OPEN' | 'FULFILLED' | 'EXPIRED';
};
