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
  ID_DOCUMENT: "Pièce d'identité",
  RECEIPT: 'Quittance',
  PHOTO: 'Photo',
  OTHER: 'Autre document',
  BANK_DETAILS: 'RIB',
  PROOF_OF_ADDRESS: 'Justificatif de domicile',
  INSURANCE_CERTIFICATE: "Attestation d'assurance",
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
  reviewStatus: 'PENDING' | 'VALIDATED' | 'REJECTED';
  validUntil: string | null;
  deleteAfter: string | null;
  uploadedById: string | null;
  createdAt: string;
};
