'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { lastCompany, useMe, useSignOut } from '@/lib/session';

/** Ouvre la dernière société consultée, ou la première. */
export default function ManagementHome() {
  const router = useRouter();
  const me = useMe();
  const signOut = useSignOut();
  const companies = me.data?.companies;

  useEffect(() => {
    if (!companies?.length) return;
    const last = lastCompany();
    const target = companies.find((c) => c.id === last) ?? companies[0]!;
    router.replace(`/gestion/${target.id}`);
  }, [companies, router]);

  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-6 px-4 py-16 md:px-8">
      {me.isError ? (
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : me.data && me.data.companies.length === 0 ? (
        <EmptyState
          title="Aucune société pour ce compte"
          description={
            me.data.isTenant
              ? 'Votre compte est celui d’un locataire. L’espace locataire arrive bientôt sur le site.'
              : 'Demandez au propriétaire de votre société de vous inviter, puis reconnectez-vous.'
          }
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
