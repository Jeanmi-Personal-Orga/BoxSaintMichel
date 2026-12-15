'use client';

import type {
  CompanyEmail,
  CompanyEmailDetail,
  EmailListQuery,
  Vault,
  TenantDocument,
  TenantLease,
  TenantPayment,
  Application,
  CandidateApplication,
  CompanyDocument,
  Dashboard,
  LeaseDetail,
  ApplicationDetail,
  Page,
  PaymentDetail,
  PaymentList,
  Site,
  TenantDetail,
  TenantListItem,
  Unit,
  UnitDetail,
  Visit,
  VisitSettings,
} from '@loumybox/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Rattachement d'une liste de documents (un seul critère à la fois). */
/** Filtres de la liste des emails (W12), tels que l'API les attend. */
export type EmailFilter = Omit<EmailListQuery, 'cursor'>;

export type DocumentFilter = { unitId: string } | { leaseId: string } | { tenantId: string };

/** Clés du cache : invalider `['companies', id]` recharge tout ce qui concerne la société. */
export const keys = {
  sites: (companyId: string) => ['companies', companyId, 'sites'] as const,
  site: (companyId: string, siteId: string) => ['companies', companyId, 'sites', siteId] as const,
  units: (companyId: string, siteId: string) =>
    ['companies', companyId, 'sites', siteId, 'units'] as const,
  unit: (companyId: string, unitId: string) => ['companies', companyId, 'units', unitId] as const,
  tenants: (companyId: string) => ['companies', companyId, 'tenants'] as const,
  tenant: (companyId: string, tenantId: string) =>
    ['companies', companyId, 'tenants', tenantId] as const,
  lease: (companyId: string, leaseId: string) =>
    ['companies', companyId, 'leases', leaseId] as const,
  documents: (companyId: string, filter: DocumentFilter) =>
    ['companies', companyId, 'documents', filter] as const,
  applications: (companyId: string) => ['companies', companyId, 'applications'] as const,
  payments: (companyId: string, query: string) =>
    ['companies', companyId, 'payments', query] as const,
  payment: (companyId: string, paymentId: string) =>
    ['companies', companyId, 'payments', 'detail', paymentId] as const,
  dashboard: (companyId: string, month: string) =>
    ['companies', companyId, 'dashboard', month] as const,
  onboarding: (companyId: string) => ['companies', companyId, 'onboarding'] as const,
  /** Demandes du candidat connecté : sous `['me']`, vidé à la déconnexion. */
  candidate: ['me', 'applications'] as const,
  visits: (companyId: string) => ['companies', companyId, 'visits'] as const,
  visitSettings: (companyId: string, siteId: string) =>
    ['companies', companyId, 'sites', siteId, 'visit-settings'] as const,
  /** Visites du visiteur connecté. */
  myVisits: ['me', 'visits'] as const,
  tenantLeases: ['tenant', 'leases'] as const,
  emails: (companyId: string, filter: EmailFilter) =>
    ['companies', companyId, 'emails', 'list', filter] as const,
  email: (companyId: string, emailId: string) =>
    ['companies', companyId, 'emails', 'one', emailId] as const,
  allEmails: (companyId: string) => ['companies', companyId, 'emails'] as const,
  vault: (companyId: string) => ['companies', companyId, 'vault'] as const,
  tenantPayments: ['tenant', 'payments'] as const,
  tenantDocuments: ['tenant', 'documents'] as const,
  application: (companyId: string, applicationId: string) =>
    ['companies', companyId, 'applications', applicationId] as const,
};

export const useSites = (companyId: string) =>
  useQuery({
    queryKey: keys.sites(companyId),
    queryFn: ({ signal }) => api<Page<Site>>(`/companies/${companyId}/sites`, { signal }),
    select: (page) => page.items,
  });

export const useSite = (companyId: string, siteId: string) =>
  useQuery({
    queryKey: keys.site(companyId, siteId),
    queryFn: ({ signal }) => api<Site>(`/companies/${companyId}/sites/${siteId}`, { signal }),
  });

export const useUnits = (companyId: string, siteId: string) =>
  useQuery({
    queryKey: keys.units(companyId, siteId),
    queryFn: ({ signal }) =>
      api<Page<Unit>>(`/companies/${companyId}/sites/${siteId}/units`, { signal }),
    select: (page) => page.items,
  });

export const useUnit = (companyId: string, unitId: string | null) =>
  useQuery({
    queryKey: keys.unit(companyId, unitId ?? ''),
    queryFn: ({ signal }) => api<UnitDetail>(`/companies/${companyId}/units/${unitId}`, { signal }),
    enabled: Boolean(unitId),
  });

export const useTenants = (companyId: string) =>
  useQuery({
    queryKey: keys.tenants(companyId),
    queryFn: ({ signal }) =>
      api<Page<TenantListItem>>(`/companies/${companyId}/tenants`, { signal }),
    select: (page) => page.items,
  });

export const useTenant = (companyId: string, tenantId: string) =>
  useQuery({
    queryKey: keys.tenant(companyId, tenantId),
    queryFn: ({ signal }) =>
      api<TenantDetail>(`/companies/${companyId}/tenants/${tenantId}`, { signal }),
  });

/** Toutes les demandes : le filtre par statut se fait dans la page (quelques dizaines au plus). */
export const useApplications = (companyId: string) =>
  useQuery({
    queryKey: keys.applications(companyId),
    queryFn: ({ signal }) =>
      api<Page<Application>>(`/companies/${companyId}/applications`, { signal }),
    select: (page) => page.items,
  });

/** Détail avec les pièces : propriétaire et gestionnaire seulement (`enabled`). */
export const useApplication = (companyId: string, applicationId: string | null, enabled = true) =>
  useQuery({
    queryKey: keys.application(companyId, applicationId ?? ''),
    queryFn: ({ signal }) =>
      api<ApplicationDetail>(`/companies/${companyId}/applications/${applicationId}`, { signal }),
    enabled: enabled && Boolean(applicationId),
  });

/** Bail avec ses échéances. */
export const useLease = (companyId: string, leaseId: string | null) =>
  useQuery({
    queryKey: keys.lease(companyId, leaseId ?? ''),
    queryFn: ({ signal }) =>
      api<LeaseDetail>(`/companies/${companyId}/leases/${leaseId}`, { signal }),
    enabled: Boolean(leaseId),
  });

/** Documents d'un box, d'un bail ou d'un locataire (l'API masque à l'associé ce qu'il ne doit pas voir). */
export const useDocuments = (companyId: string, filter: DocumentFilter) =>
  useQuery({
    queryKey: keys.documents(companyId, filter),
    queryFn: ({ signal }) =>
      api<Page<CompanyDocument>>(
        `/companies/${companyId}/documents?${new URLSearchParams(filter as Record<string, string>)}`,
        { signal },
      ),
    select: (page) => page.items,
  });

/** Échéances filtrées (`month`, `status`, `siteId`, `tenantId`…), avec leurs totaux. */
export const usePayments = (companyId: string, query: Record<string, string> = {}) => {
  const search = new URLSearchParams(query).toString();
  return useQuery({
    queryKey: keys.payments(companyId, search),
    queryFn: ({ signal }) =>
      api<PaymentList>(`/companies/${companyId}/payments${search ? `?${search}` : ''}`, {
        signal,
      }),
  });
};

/**
 * Toutes les échéances d'un mois, pages enchaînées (un mois compte au plus quelques centaines
 * d'échéances) : les filtres par statut se font dans la page, les totaux sont ceux du mois.
 */
export const useMonthPayments = (companyId: string | null, month: string) =>
  useQuery({
    // Sans société : « Toutes les sociétés » (W21), sous `['me']`, vidé à la déconnexion.
    queryKey: companyId
      ? keys.payments(companyId, `month=${month}&all`)
      : (['me', 'payments', month] as const),
    queryFn: async ({ signal }) => {
      const path = companyId ? `/companies/${companyId}/payments` : '/me/payments';
      const url = (cursor: string | null) =>
        `${path}?month=${month}&limit=200${cursor ? `&cursor=${cursor}` : ''}`;
      const first = await api<PaymentList>(url(null), { signal });
      const items = [...first.items];
      for (let cursor = first.nextCursor; cursor;) {
        const next = await api<PaymentList>(url(cursor), { signal });
        items.push(...next.items);
        cursor = next.nextCursor;
      }
      return { totals: first.totals, items };
    },
  });

export const usePayment = (companyId: string, paymentId: string | null) =>
  useQuery({
    queryKey: keys.payment(companyId, paymentId ?? ''),
    queryFn: ({ signal }) =>
      api<PaymentDetail>(`/companies/${companyId}/payments/${paymentId}`, { signal }),
    enabled: Boolean(paymentId),
  });

/** Tableau de bord ; `month` (AAAA-MM) ne change que le calendrier. */
export const useDashboard = (companyId: string | null, month: string) =>
  useQuery({
    // Sans société : « Toutes les sociétés » (W21).
    queryKey: companyId ? keys.dashboard(companyId, month) : (['me', 'dashboard', month] as const),
    queryFn: ({ signal }) =>
      api<Dashboard>(
        companyId
          ? `/companies/${companyId}/dashboard?month=${month}`
          : `/me/dashboard?month=${month}`,
        { signal },
      ),
    placeholderData: (previous) => previous,
  });

/** Demandes du candidat connecté, pour l'espace locataire. */
export const useCandidateApplications = () =>
  useQuery({
    queryKey: keys.candidate,
    queryFn: ({ signal }) => api<Page<CandidateApplication>>('/me/applications', { signal }),
    select: (page) => page.items,
  });

/** Visites de la société : les 30 derniers jours et à venir. */
export const useVisits = (companyId: string) =>
  useQuery({
    queryKey: keys.visits(companyId),
    queryFn: ({ signal }) => api<Page<Visit>>(`/companies/${companyId}/visits`, { signal }),
    select: (page) => page.items,
  });

export const useVisitSettings = (companyId: string, siteId: string) =>
  useQuery({
    queryKey: keys.visitSettings(companyId, siteId),
    queryFn: ({ signal }) =>
      api<VisitSettings>(`/companies/${companyId}/sites/${siteId}/visit-settings`, { signal }),
  });

/** Visites demandées par l'utilisateur connecté. */
export const useMyVisits = () =>
  useQuery({
    queryKey: keys.myVisits,
    queryFn: ({ signal }) => api<Page<Visit>>('/me/visits', { signal }),
    select: (page) => page.items,
  });

/** Portail locataire : ses baux, toutes sociétés confondues. */
export const useTenantLeases = () =>
  useQuery({
    queryKey: keys.tenantLeases,
    queryFn: ({ signal }) => api<Page<TenantLease>>('/tenant/leases', { signal }),
    select: (page) => page.items,
  });

export const useTenantPayments = () =>
  useQuery({
    queryKey: keys.tenantPayments,
    queryFn: ({ signal }) => api<Page<TenantPayment>>('/tenant/payments', { signal }),
    select: (page) => page.items,
  });

export const useTenantDocuments = () =>
  useQuery({
    queryKey: keys.tenantDocuments,
    queryFn: ({ signal }) => api<Page<TenantDocument>>('/tenant/documents', { signal }),
    select: (page) => page.items,
    // Une quittance téléchargée pour la première fois devient un document : relire à l'ouverture.
    refetchOnMount: 'always',
  });

/** Emails de la société, par pages de 50 (« Voir les emails plus anciens »). */
export const useEmails = (companyId: string, filter: EmailFilter, enabled = true) =>
  useInfiniteQuery({
    queryKey: keys.emails(companyId, filter),
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) => {
      const params = new URLSearchParams(
        Object.entries({ ...filter, ...(pageParam ? { cursor: pageParam } : {}) })
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)]),
      );
      return api<Page<CompanyEmail>>(`/companies/${companyId}/emails?${params}`, { signal });
    },
    getNextPageParam: (page) => page.nextCursor,
  });

export const useEmail = (companyId: string, emailId: string | null) =>
  useQuery({
    queryKey: keys.email(companyId, emailId ?? ''),
    enabled: emailId !== null,
    queryFn: ({ signal }) =>
      api<CompanyEmailDetail>(`/companies/${companyId}/emails/${emailId}`, { signal }),
  });

/** Coffre-fort : documents et emails par société, site et box. */
export const useVault = (companyId: string) =>
  useQuery({
    queryKey: keys.vault(companyId),
    queryFn: ({ signal }) => api<Vault>(`/companies/${companyId}/vault`, { signal }),
  });
