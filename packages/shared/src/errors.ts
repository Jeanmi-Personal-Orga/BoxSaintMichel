/** Codes d'erreur de l'API : `{ "error": { "code", "message", "details"? } }`. */
export const API_ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'TOKEN_EXPIRED',
  'INVALID_CREDENTIALS',
  'INVALID_REFRESH_TOKEN',
  'FORBIDDEN',
  'NOT_FOUND',
  'EMAIL_TAKEN',
  'ALREADY_MEMBER',
  'LAST_OWNER',
  'COMPANY_HAS_ACTIVE_LEASES',
  'SITE_HAS_ACTIVE_LEASES',
  'UNIT_HAS_LEASES',
  'UNIT_REFERENCE_TAKEN',
  'IMPORT_INVALID_FILE',
  'UNSUPPORTED_MEDIA_TYPE',
  'UNIT_NOT_AVAILABLE',
  'TENANT_EMAIL_TAKEN',
  'APPLICATION_NOT_PENDING',
  'DOCUMENTS_NOT_VALIDATED',
  'UNIT_ALREADY_LEASED',
  'LEASE_NOT_DRAFT',
  'LEASE_NOT_ACTIVE',
  'DEPOSIT_ALREADY_EXISTS',
  'INVITATION_INVALID',
  'INVITATION_EMAIL_MISMATCH',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiErrorBody = {
  error: { code: ApiErrorCode | (string & {}); message: string; details?: unknown };
};
