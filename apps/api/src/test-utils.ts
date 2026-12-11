import type { CompanyRole } from '@loumybox/shared';
import type { PrismaClient } from '@prisma/client';
import { hashPassword } from './auth/passwords.ts';

/** Préfixe unique par fichier de test, pour ne jamais toucher aux données des autres. */
export const runId = (name: string) =>
  `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export async function createUser(prisma: PrismaClient, email: string, password = 'motdepasse1') {
  return prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      firstName: 'Test',
      lastName: email.split('@')[0]!,
    },
  });
}

/** Société avec un membre par rôle, un locataire (sans adhésion) et un utilisateur extérieur. */
export async function createCompanyWithRoles(prisma: PrismaClient, run: string) {
  const users = {} as Record<CompanyRole | 'TENANT' | 'OUTSIDER', { id: string; email: string }>;
  for (const key of ['OWNER', 'MANAGER', 'PARTNER', 'TENANT', 'OUTSIDER'] as const) {
    users[key] = await createUser(prisma, `${key.toLowerCase()}-${run}@example.test`);
  }
  const company = await prisma.company.create({
    data: {
      name: `SCI ${run}`,
      memberships: {
        create: (['OWNER', 'MANAGER', 'PARTNER'] as const).map((role) => ({
          userId: users[role].id,
          role,
        })),
      },
      tenants: {
        create: {
          userId: users.TENANT.id,
          firstName: 'Test',
          lastName: 'Locataire',
          email: users.TENANT.email,
        },
      },
    },
  });
  // Le locataire extérieur est membre d'une autre société : il ne doit rien voir de la première.
  await prisma.company.create({
    data: {
      name: `Autre ${run}`,
      memberships: { create: { userId: users.OUTSIDER.id, role: 'OWNER' } },
    },
  });
  return { company, users };
}

export async function deleteRun(prisma: PrismaClient, run: string) {
  // Baux et échéances d'abord : ils protègent les box et les locataires de la suppression.
  const leases = { tenant: { company: { name: { contains: run } } } };
  await prisma.payment.deleteMany({ where: { lease: leases } });
  await prisma.lease.deleteMany({ where: leases });
  await prisma.company.deleteMany({ where: { name: { contains: run } } });
  await prisma.user.deleteMany({ where: { email: { contains: run } } });
}

/**
 * Pièce d'identité validée sur une demande : sans elle, la demande ne peut pas être acceptée.
 * Pas de fichier sur le disque ; la clé est unique.
 */
export async function addValidatedId(prisma: PrismaClient, applicationId: string) {
  const application = await prisma.application.findUniqueOrThrow({
    where: { id: applicationId },
    select: { tenantId: true, tenant: { select: { companyId: true } } },
  });
  return prisma.document.create({
    data: {
      companyId: application.tenant.companyId,
      tenantId: application.tenantId,
      applicationId,
      type: 'ID_DOCUMENT',
      fileKey: `test/${applicationId}/${Date.now()}-id.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 1,
      reviewStatus: 'VALIDATED',
    },
  });
}
