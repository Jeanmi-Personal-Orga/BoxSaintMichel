'use client';

import type { Page, Site, Unit, UnitDetail } from '@loumybox/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Clés du cache : invalider `['companies', id]` recharge tout ce qui concerne la société. */
export const keys = {
  sites: (companyId: string) => ['companies', companyId, 'sites'] as const,
  site: (companyId: string, siteId: string) => ['companies', companyId, 'sites', siteId] as const,
  units: (companyId: string, siteId: string) =>
    ['companies', companyId, 'sites', siteId, 'units'] as const,
  unit: (companyId: string, unitId: string) => ['companies', companyId, 'units', unitId] as const,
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
