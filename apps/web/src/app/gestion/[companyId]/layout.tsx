'use client';

import { useParams } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { AppShell } from '@/components/app/app-shell';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { CompanyProvider, rememberCompany, useMe } from '@/lib/session';
import Link from 'next/link';

export default function CompanyLayout({ children }: { children: ReactNode }) {
  const { companyId } = useParams<{ companyId: string }>();
  const me = useMe();
  const company = me.data?.companies.find((c) => c.id === companyId);

  useEffect(() => {
    if (company) rememberCompany(company.id);
  }, [company]);

  if (me.isError) {
    return (
      <main className="mx-auto max-w-[640px] px-4 py-16">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </main>
    );
  }
  if (!me.data) {
    return (
      <main className="mx-auto max-w-[640px] px-4 py-16">
        <LoadingBlock />
      </main>
    );
  }
  if (!company) {
    return (
      <main className="mx-auto max-w-[640px] px-4 py-16">
        <EmptyState
          title="Société introuvable"
          description="Elle n’existe plus ou vous n’en êtes pas membre. Revenez à vos sociétés."
          action={
            <Button asChild>
              <Link href="/gestion">Mes sociétés</Link>
            </Button>
          }
        />
      </main>
    );
  }
  return (
    <CompanyProvider value={{ me: me.data, company }}>
      <AppShell>{children}</AppShell>
    </CompanyProvider>
  );
}
