'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { unfinishedCompany } from '@/lib/onboarding';
import { lastCompany, useMe } from '@/lib/session';

/**
 * Ouvre la dernière société consultée, ou la première. Un propriétaire dont la prise en main
 * n'est pas finie y reprend ; un compte sans société la commence, sauf un locataire, qui va à
 * son espace.
 */
export default function ManagementHome() {
  const router = useRouter();
  const me = useMe();
  const companies = me.data?.companies;
  const isTenant = me.data?.isTenant;

  useEffect(() => {
    if (!companies) return;
    if (companies.length === 0) {
      router.replace(isTenant ? '/espace' : '/gestion/prise-en-main');
      return;
    }
    const unfinished = unfinishedCompany(companies);
    if (unfinished) {
      router.replace(`/gestion/prise-en-main?societe=${unfinished.id}`);
      return;
    }
    const last = lastCompany();
    const target = companies.find((c) => c.id === last) ?? companies[0]!;
    router.replace(`/gestion/${target.id}`);
  }, [companies, isTenant, router]);

  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-6 px-4 py-16 md:px-8">
      {me.isError ? (
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : (
        <LoadingBlock />
      )}
    </main>
  );
}
