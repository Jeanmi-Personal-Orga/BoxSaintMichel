import { COMPANY_ROLES, DOCUMENT_TYPES, UNIT_STATUSES } from '@loumybox/shared';
import { CompanyRole, DocumentType, UnitStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';

// Les constantes partagées avec le web et le mobile doivent suivre les enums du schéma Prisma.
describe('constantes partagées', () => {
  it('COMPANY_ROLES = enum CompanyRole', () => {
    expect([...COMPANY_ROLES].sort()).toEqual(Object.values(CompanyRole).sort());
  });

  it('UNIT_STATUSES = enum UnitStatus', () => {
    expect([...UNIT_STATUSES].sort()).toEqual(Object.values(UnitStatus).sort());
  });

  it('DOCUMENT_TYPES = enum DocumentType', () => {
    expect([...DOCUMENT_TYPES].sort()).toEqual(Object.values(DocumentType).sort());
  });
});
