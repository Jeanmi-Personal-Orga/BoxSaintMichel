'use client';

import { ErrorState, LoadingBlock } from '@/components/app/states';
import { DocumentRow, PortalCard } from '@/components/portal/portal-cards';
import { PortalPage } from '@/components/portal/portal-page';
import { useTenantDocuments } from '@/lib/queries';

/** « Documents » (maquette « Navigation / 03 ») : bail, quittances, pièces transmises. */
export default function DocumentsPage() {
  const documents = useTenantDocuments();
  return (
    <PortalPage title="Documents">
      {() => (
        <PortalCard title="Mes documents">
          {documents.isError ? (
            <ErrorState error={documents.error} onRetry={() => void documents.refetch()} />
          ) : !documents.data ? (
            <LoadingBlock lines={4} />
          ) : documents.data.length === 0 ? (
            <p className="text-[13px] leading-5 text-muted-foreground">
              Le bail signé et vos quittances apparaîtront ici.
            </p>
          ) : (
            <ul className="flex flex-col">
              {documents.data.map((d) => (
                <DocumentRow key={d.id} document={d} />
              ))}
            </ul>
          )}
        </PortalCard>
      )}
    </PortalPage>
  );
}
