'use client';

import type { TenantDocumentType } from '@loumybox/shared';
import { Camera } from 'lucide-react';
import { useState } from 'react';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import {
  DocumentUploadDialog,
  InsuranceBanner,
  openLeases,
} from '@/components/portal/document-upload';
import { DocumentRow, PortalCard } from '@/components/portal/portal-cards';
import { PortalPage } from '@/components/portal/portal-page';
import { Button } from '@/components/ui/button';
import { useTenantDocuments } from '@/lib/queries';

/**
 * « Documents » (maquette « Navigation / 03 ») : bail, quittances, pièces transmises, et le dépôt
 * d'un document, dont l'attestation d'assurance demandée par le site.
 */
export default function DocumentsPage() {
  const documents = useTenantDocuments();
  const [upload, setUpload] = useState<{ leaseId: string; type: TenantDocumentType } | null>(null);
  return (
    <PortalPage title="Documents">
      {(leases) => {
        const open = openLeases(leases);
        return (
          <>
            <InsuranceBanner
              leases={open}
              onUpload={(leaseId) => setUpload({ leaseId, type: 'INSURANCE_CERTIFICATE' })}
            />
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
            {open.length > 0 ? (
              <Button
                variant="outline"
                size="lg"
                className="h-12"
                onClick={() =>
                  setUpload({
                    leaseId: (open.find((l) => l.insuranceNeeded) ?? open[0]!).id,
                    type: open.some((l) => l.insuranceNeeded) ? 'INSURANCE_CERTIFICATE' : 'OTHER',
                  })
                }
              >
                <Camera aria-hidden strokeWidth={1.5} />
                Déposer un document
              </Button>
            ) : null}
            {upload ? (
              <DocumentUploadDialog
                key={`${upload.leaseId}-${upload.type}`}
                open
                onOpenChange={(o) => !o && setUpload(null)}
                leases={open}
                initial={upload}
              />
            ) : null}
          </>
        );
      }}
    </PortalPage>
  );
}
