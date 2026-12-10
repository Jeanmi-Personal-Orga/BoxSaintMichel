import type { Metadata } from 'next';
import { ComingSoon } from '@/components/app/coming-soon';
import { PageHeader } from '@/components/app/page-header';

export const metadata: Metadata = { title: 'Documents' };

export default function Page() {
  return (
    <>
      <PageHeader title="Documents" />
      <ComingSoon what="Les documents de la société arrivent avec la tâche W4." />
    </>
  );
}
