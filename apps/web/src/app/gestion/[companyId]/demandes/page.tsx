import type { Metadata } from 'next';
import { ComingSoon } from '@/components/app/coming-soon';
import { PageHeader } from '@/components/app/page-header';

export const metadata: Metadata = { title: 'Demandes' };

export default function Page() {
  return (
    <>
      <PageHeader title="Demandes" />
      <ComingSoon what="Les demandes de location arrivent avec la tâche W3." />
    </>
  );
}
