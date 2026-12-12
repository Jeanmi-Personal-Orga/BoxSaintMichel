import type { CompanyEmail, Vault } from '@loumybox/shared';

// Emails rangés (W12) : règles d'affichage, sans React.

/** Correspondant affiché : le locataire s'il est connu, sinon l'adresse de l'autre côté. */
export function correspondent(
  e: Pick<CompanyEmail, 'direction' | 'fromAddress' | 'toAddress' | 'tenant'>,
) {
  if (e.tenant) return `${e.tenant.firstName} ${e.tenant.lastName}`;
  return e.direction === 'IN' ? e.fromAddress : e.toAddress;
}

/** Initiales du correspondant : « SB », ou « — » pour une adresse inconnue. */
export function correspondentInitials(e: Pick<CompanyEmail, 'tenant'>) {
  if (!e.tenant) return '—';
  return `${e.tenant.firstName.charAt(0)}${e.tenant.lastName.charAt(0)}`.toUpperCase();
}

/** « Rangé dans » : le box, sinon le locataire, sinon rien (à ranger). */
export function filedIn(e: Pick<CompanyEmail, 'unit' | 'tenant'>) {
  if (e.unit) return `Box ${e.unit.reference}`;
  if (e.tenant) return `${e.tenant.firstName} ${e.tenant.lastName}`;
  return null;
}

/** Détail d'une ligne du coffre-fort : « Sophie Bernard · 2 documents, 1 email ». */
export function vaultLine(documents: number, emails: number | null) {
  const parts = [
    documents === 0 ? null : `${documents} document${documents > 1 ? 's' : ''}`,
    !emails ? null : `${emails} email${emails > 1 ? 's' : ''}`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Aucun document';
}

/** Boîte de la liste « Rangé dans » : chaque box, groupé par site. */
export const unitOptions = (vault: Vault) =>
  vault.sites.map((s) => ({
    site: s.name,
    units: s.units.map((u) => ({
      id: u.id,
      label: `Box ${u.reference}${u.tenantName ? ` · ${u.tenantName}` : ''}`,
    })),
  }));

/** Objet d'une réponse : « Re : … », sans empiler les « Re ». */
export const replySubject = (subject: string) =>
  /^re ?:/i.test(subject.trim()) ? subject.trim() : `Re : ${subject.trim()}`;

/** « 1 pièce jointe », « 2 pièces jointes » (maquette « Documents et emails »). */
export const attachmentsLabel = (count: number) =>
  `${count} ${count > 1 ? 'pièces jointes' : 'pièce jointe'}`;
