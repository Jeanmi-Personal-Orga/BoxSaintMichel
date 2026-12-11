'use client';

import type { TenantLease } from '@loumybox/shared';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { useTenantLeases } from '@/lib/queries';

/**
 * Page du portail : titre, puis le contenu une fois les baux chargés. Sans bail, le texte de la
 * charte (« Votre bail apparaîtra ici… »).
 */
export function PortalPage({
  title,
  children,
}: {
  title: string;
  children: (leases: TenantLease[]) => ReactNode;
}) {
  const leases = useTenantLeases();
  return (
    <main className="mx-auto flex max-w-[860px] flex-col gap-6 px-2 py-8 lg:px-8">
      <h1 className="font-serif text-[36px] leading-[44px]">{title}</h1>
      {leases.isError ? (
        <ErrorState error={leases.error} onRetry={() => void leases.refetch()} />
      ) : !leases.data ? (
        <LoadingBlock lines={5} />
      ) : leases.data.length === 0 ? (
        <EmptyState
          title="Pas encore de bail"
          description="Votre bail apparaîtra ici dès que le propriétaire l'aura créé."
        />
      ) : (
        children(leases.data)
      )}
    </main>
  );
}
