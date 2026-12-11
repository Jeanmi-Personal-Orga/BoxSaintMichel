'use client';

import Link from 'next/link';
import { use } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { DocumentsForm } from '@/components/tenant-space/documents-form';
import { Button } from '@/components/ui/button';
import { useCandidateApplications } from '@/lib/queries';

/** Pièces d'une demande : dépôt, remplacement, pièce redemandée, encadré RGPD. */
export default function DocumentsPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = use(params);
  const applications = useCandidateApplications();
  const application = applications.data?.find((a) => a.id === applicationId);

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
  if (!application) {
    return (
      <main className="mx-auto max-w-[640px] px-2 py-10">
        <EmptyState
          title="Demande introuvable"
          description="Cette demande n’existe pas ou n’est pas la vôtre."
          action={
            <Button asChild>
              <Link href="/espace">Retour à mon box</Link>
            </Button>
          }
        />
      </main>
    );
  }
  return <DocumentsForm application={application} />;
}
