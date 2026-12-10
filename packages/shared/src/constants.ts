/** Rôle d'un utilisateur dans une société. Le locataire n'a pas de rôle : il passe par son portail. */
export const COMPANY_ROLES = ['OWNER', 'MANAGER', 'PARTNER'] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

/** Statut d'un box. « Impayé » est le statut d'une échéance, pas d'un box. */
export const UNIT_STATUSES = ['FREE', 'PENDING', 'OCCUPIED'] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

/** Libellés des rôles affichés dans les interfaces. */
export const ROLE_LABELS: Record<CompanyRole, string> = {
  OWNER: 'Propriétaire',
  MANAGER: 'Gestionnaire',
  PARTNER: 'Associé',
};
