'use client';

import Link from 'next/link';
import { use } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { LeaseSign } from '@/components/tenant-space/lease-sign';
import { Button } from '@/components/ui/button';
import { useCandidateApplications } from '@/lib/queries';

/** Bail du candidat : lecture, signature simulée, puis ce qu'il reste à régler. */
export default function LeasePage({ params }: { params: Promise<{ leaseId: string }> }) {
  const { leaseId } = use(params);
  const applications = useCandidateApplications();
  const application = applications.data?.find((a) => a.lease?.id === leaseId);

  if (applications.isError) {
    return (
      <main className="mx-auto max-w-[640px] px-2 py-10">
        <ErrorState error={applications.error} onRetry={() => void applications.refetch()} />
      </main>
    );
  }
  if (!applications.data) {
    return (
      <main className="mx-auto max-w-[1100px] px-2 py-10 lg:px-8">
        <LoadingBlock lines={6} />
      </main>
    );
  }
  if (!application?.lease) {
    return (
      <main className="mx-auto max-w-[640px] px-2 py-10">
        <EmptyState
          title="Bail introuvable"
          description="Ce bail n’existe pas ou n’est pas le vôtre."
          action={
            <Button asChild>
              <Link href="/espace">Retour à mon box</Link>
            </Button>
          }
        />
      </main>
    );
  }
  return <LeaseSign application={application} lease={application.lease} />;
}
