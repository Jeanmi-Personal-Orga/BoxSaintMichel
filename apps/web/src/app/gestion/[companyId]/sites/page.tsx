import type { Metadata } from 'next';
import { ComingSoon } from '@/components/app/coming-soon';
import { PageHeader } from '@/components/app/page-header';

export const metadata: Metadata = { title: 'Sites et box' };

export default function Page() {
  return (
    <>
      <PageHeader title="Sites et box" />
      <ComingSoon what="La liste de vos sites et de leurs box, avec l’import Excel, arrive avec la tâche W2." />
    </>
  );
}
