'use client';

import type { TenantLease } from '@loumybox/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import {
  AccessCodeCard,
  DocumentRow,
  MyBoxesCard,
  NextPaymentCard,
  OwnerCard,
  PaymentRow,
  PortalCard,
} from '@/components/portal/portal-cards';
import { currentLease } from '@/lib/portal';
import { useTenantDocuments, useTenantPayments } from '@/lib/queries';

const seeAll = (href: string, label: string) => (
  <Link
    href={href}
    className="shrink-0 text-[13px] font-semibold whitespace-nowrap text-primary hover:underline"
  >
    {label}
  </Link>
);

/** « Mon box » d'un locataire : code, prochain loyer, quittances, bail, propriétaire, ses box. */
export function PortalHome({ leases, firstName }: { leases: TenantLease[]; firstName?: string }) {
  const lease = currentLease(leases, useSearchParams().get('bail'))!;
  const payments = useTenantPayments();
  const documents = useTenantDocuments();
  const history = (payments.data ?? []).filter(
    (p) => p.leaseId === lease.id && p.amountPaidCents > 0,
  );
  const leaseDocuments = (documents.data ?? []).filter(
    (d) => d.unitReference === lease.unit.reference && d.type !== 'RECEIPT',
  );

  return (
    <main className="mx-auto flex max-w-[1100px] flex-col gap-6 px-2 py-8 lg:px-8">
      <div className="flex flex-col gap-1">
        <p className="text-[13px] leading-5 text-muted-foreground">
          {lease.unit.site.name} · Box {lease.unit.reference}
        </p>
        <h1 className="font-serif text-[36px] leading-[44px]">
          Bonjour{firstName ? ` ${firstName}` : ''}
        </h1>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <AccessCodeCard lease={lease} />
            <NextPaymentCard lease={lease} />
          </div>
          <PortalCard
            title="Historique et quittances"
            action={seeAll('/espace/paiements', 'Tous les paiements')}
          >
            {payments.isError ? (
              <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
            ) : !payments.data ? (
              <LoadingBlock lines={2} />
            ) : history.length === 0 ? (
              <p className="text-[13px] leading-5 text-muted-foreground">
                Vos quittances arriveront ici, chaque mois, dès que le propriétaire aura reçu votre
                paiement.
              </p>
            ) : (
              <ul className="flex flex-col">
                {history.slice(0, 3).map((p) => (
                  <PaymentRow key={p.id} payment={p} />
                ))}
              </ul>
            )}
          </PortalCard>
          <PortalCard
            title="Bail et documents"
            action={seeAll('/espace/documents', 'Tous les documents')}
          >
            {documents.isError ? (
              <ErrorState error={documents.error} onRetry={() => void documents.refetch()} />
            ) : !documents.data ? (
              <LoadingBlock lines={2} />
            ) : leaseDocuments.length === 0 ? (
              <p className="text-[13px] leading-5 text-muted-foreground">
                Le bail signé apparaîtra ici dès que le propriétaire l’aura déposé.
              </p>
            ) : (
              <ul className="flex flex-col">
                {leaseDocuments.slice(0, 4).map((d) => (
                  <DocumentRow key={d.id} document={d} />
                ))}
              </ul>
            )}
          </PortalCard>
        </div>
        <aside className="flex flex-col gap-4">
          <OwnerCard lease={lease} />
          <MyBoxesCard leases={leases} current={lease} />
        </aside>
      </div>
    </main>
  );
}
