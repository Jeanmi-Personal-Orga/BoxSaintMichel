import type { Metadata } from 'next';
import { ComingSoon } from '@/components/app/coming-soon';
import { PageHeader } from '@/components/app/page-header';

export const metadata: Metadata = { title: 'Locataires' };

export default function Page() {
  return (
    <>
      <PageHeader title="Locataires" />
      <ComingSoon what="Les fiches des locataires arrivent avec la tâche W3." />
    </>
  );
}
