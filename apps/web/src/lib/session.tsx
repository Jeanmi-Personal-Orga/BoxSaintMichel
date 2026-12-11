'use client';

import type { Me, MeCompany } from '@loumybox/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect } from 'react';
import { api, setSessionEndedHandler } from '@/lib/api';

export const ME_KEY = ['me'] as const;
/** Dernière société ouverte, pour y revenir à la prochaine visite. */
const LAST_COMPANY_KEY = 'loumybox.lastCompany';

export const rememberCompany = (id: string) => {
  try {
    localStorage.setItem(LAST_COMPANY_KEY, id);
  } catch {
    // Navigation privée : sans conséquence.
  }
};
export const lastCompany = () => {
  try {
    return localStorage.getItem(LAST_COMPANY_KEY);
  } catch {
    return null;
  }
};

export const useMe = () =>
  useQuery({ queryKey: ME_KEY, queryFn: ({ signal }) => api<Me>('/me', { signal }) });

/** Envoie vers la connexion dès que l'API dit que la session est terminée. */
export function SessionWatcher() {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  useEffect(() => {
    setSessionEndedHandler(() => {
      queryClient.clear();
      router.replace(`/connexion?suite=${encodeURIComponent(pathname)}&expiree=1`);
    });
    return () => setSessionEndedHandler(null);
  }, [router, pathname, queryClient]);
  return null;
}

export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await fetch('/api/session/logout', { method: 'POST', headers: { 'x-loumybox': '1' } }).catch(
      () => undefined,
    );
    queryClient.clear();
    router.replace('/connexion');
    router.refresh();
  }, [router, queryClient]);
}

type CompanyContext = { me: Me; company: MeCompany };
const Context = createContext<CompanyContext | null>(null);

export function CompanyProvider({
  value,
  children,
}: {
  value: CompanyContext;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Société ouverte et rôle de l'utilisateur dans celle-ci. */
export function useCompany() {
  const value = useContext(Context);
  if (!value) throw new Error('useCompany hors de l’espace de gestion');
  return value;
}

/** Les actions réservées au propriétaire et au gestionnaire sont masquées pour l'associé. */
export const canEdit = (company: MeCompany) => company.role !== 'PARTNER';
