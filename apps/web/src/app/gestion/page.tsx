'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { unfinishedCompany } from '@/lib/onboarding';
import { lastCompany, useMe, useSignOut } from '@/lib/session';

/**
 * Ouvre la dernière société consultée, ou la première. Un propriétaire dont la prise en main
 * n'est pas finie y reprend ; un compte sans société (hors locataire) la commence.
 */
export default function ManagementHome() {
  const router = useRouter();
  const me = useMe();
  const signOut = useSignOut();
  const companies = me.data?.companies;
  const isTenant = me.data?.isTenant;

  useEffect(() => {
    if (!companies) return;
    if (companies.length === 0) {
      if (!isTenant) router.replace('/gestion/prise-en-main');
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
      ) : me.data && me.data.companies.length === 0 && me.data.isTenant ? (
        <EmptyState
          title="Aucune société pour ce compte"
          description="Votre compte est celui d’un locataire. L’espace locataire arrive bientôt sur le site."
          action={
            <Button variant="outline" onClick={() => void signOut()}>
              Se déconnecter
            </Button>
          }
        />
      ) : (
        <LoadingBlock />
      )}
    </main>
  );
}
