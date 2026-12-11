'use client';

import { ErrorState, LoadingBlock } from '@/components/app/states';
import { NextPaymentCard, PaymentRow, PortalCard } from '@/components/portal/portal-cards';
import { PortalPage } from '@/components/portal/portal-page';
import { PAYMENT_PREFERENCES } from '@/lib/labels';
import { maskIban } from '@/lib/portal';
import { useTenantPayments } from '@/lib/queries';

/** « Paiements » (maquette « Navigation / 02 ») : prochain loyer, mode de paiement, quittances. */
export default function PaymentsPage() {
  const payments = useTenantPayments();
  return (
    <PortalPage title="Paiements">
      {(leases) => {
        const active = leases.filter((l) => l.status !== 'ENDED');
        const several = leases.length > 1;
        return (
          <>
            {active.map((lease) => (
              <div key={lease.id} className="flex flex-col gap-4">
                {several ? (
                  <h2 className="text-[13px] leading-5 font-semibold text-muted-foreground uppercase">
                    Box {lease.unit.reference} · {lease.unit.site.name}
                  </h2>
                ) : null}
                <div className="grid gap-4 md:grid-cols-2">
                  <NextPaymentCard lease={lease} />
                  <PortalCard>
                    <p className="text-[14px] leading-5 text-muted-foreground">Mode de paiement</p>
                    <p className="text-[16px] leading-6 font-semibold">
                      {PAYMENT_PREFERENCES[lease.paymentPreference]}
                    </p>
                    <p className="text-[13px] leading-5 text-muted-foreground">
                      Référence {lease.paymentReference} · le {lease.paymentDay} du mois
                      {lease.company.bank
                        ? ` · ${maskIban(lease.company.bank.iban)}${lease.company.bank.bic ? ` · ${lease.company.bank.bic}` : ''}`
                        : ''}
                    </p>
                  </PortalCard>
                </div>
              </div>
            ))}
            <PortalCard title="Historique et quittances">
              {payments.isError ? (
                <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
              ) : !payments.data ? (
                <LoadingBlock lines={3} />
              ) : payments.data.length === 0 ? (
                <p className="text-[13px] leading-5 text-muted-foreground">
                  Aucune échéance pour l’instant.
                </p>
              ) : (
                <ul className="flex flex-col">
                  {payments.data.map((p) => (
                    <PaymentRow key={p.id} payment={p} showUnit={several} />
                  ))}
                </ul>
              )}
              <p className="text-[12px] leading-4 text-muted-foreground">
                Vos prochaines quittances arriveront ici, chaque mois. Pour changer de mode de
                paiement, passez par Compte.
              </p>
            </PortalCard>
          </>
        );
      }}
    </PortalPage>
  );
}
