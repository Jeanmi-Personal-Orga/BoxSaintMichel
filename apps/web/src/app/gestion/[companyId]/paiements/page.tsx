import type { Metadata } from 'next';
import { ComingSoon } from '@/components/app/coming-soon';
import { PageHeader } from '@/components/app/page-header';

export const metadata: Metadata = { title: 'Paiements' };

export default function Page() {
  return (
    <>
      <PageHeader title="Paiements" />
      <ComingSoon what="Le suivi des loyers arrive avec la tâche W5." />
    </>
  );
}
