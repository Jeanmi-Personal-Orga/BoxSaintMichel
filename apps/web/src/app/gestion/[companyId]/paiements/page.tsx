'use client';

import type { PaymentListItem } from '@loumybox/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { PaymentBadge, PaymentSheet } from '@/components/payments/payment-sheet';
import { Button } from '@/components/ui/button';
import { fileUrl } from '@/lib/api';
import { formatCents, formatShortDate, monthTitle, parisMonth, shiftMonth } from '@/lib/format';
import { fullName, PAYMENT_METHODS } from '@/lib/labels';
import { remindedLabel, remindedRecently } from '@/lib/payments';
import { useMonthPayments } from '@/lib/queries';
import { ALL_COMPANIES, canEdit, useAllCompanies, useCompany } from '@/lib/session';

type Filter = 'ALL' | 'PAID' | 'WAITING' | 'LATE';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'Tous' },
  { value: 'PAID', label: 'Payé' },
  { value: 'WAITING', label: 'En attente' },
  { value: 'LATE', label: 'En retard' },
];
const matches = (filter: Filter, p: PaymentListItem) =>
  filter === 'ALL' ||
  (filter === 'WAITING' ? p.status === 'PENDING' || p.status === 'PARTIAL' : p.status === filter);

/** Les retards d'abord, puis ce qui reste à recevoir, puis les paiements reçus. */
const ORDER = { LATE: 0, PARTIAL: 1, PENDING: 2, PAID: 3 } as const;
const byUrgency = (a: PaymentListItem, b: PaymentListItem) =>
  ORDER[a.status] - ORDER[b.status] ||
  a.dueDate.localeCompare(b.dueDate) ||
  a.lease.unit.reference.localeCompare(b.lease.unit.reference, 'fr', { numeric: true });

/** Mode reçu, ou mode annoncé par le locataire tant que rien n'est reçu. */
const modeOf = (p: PaymentListItem) =>
  PAYMENT_METHODS[p.method ?? p.lease.tenant.paymentPreference];
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Filtre lu dans l'adresse (liens du tableau de bord) : ?statut=retard. */
const FROM_URL: Record<string, Filter> = { paye: 'PAID', attente: 'WAITING', retard: 'LATE' };

function Indicator({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card border bg-card p-3 md:gap-2 md:p-6">
      <p className="text-[12px] leading-4 font-medium text-muted-foreground md:text-[13px] md:leading-5">
        {label}
      </p>
      <p className="tabular text-[18px] leading-7 font-medium md:text-[28px] md:leading-9">
        {value}
      </p>
      <p className="hidden text-[12px] leading-4 text-muted-foreground md:block">{detail}</p>
    </div>
  );
}

/** Suivi des paiements (maquette « Web / D / 02 ») : un mois, ses totaux et ses échéances. */
export default function PaymentsPage() {
  const { me, company } = useCompany();
  // « Toutes les sociétés » (W21) : chaque ligne porte sa société et ses droits.
  const all = useAllCompanies();
  const companyOf = (p: PaymentListItem) =>
    me.companies.find((c) => c.id === (p.company?.id ?? company.id)) ?? company;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = params.get('mois') ?? '';
  const month = MONTH.test(asked) ? asked : parisMonth();
  const query = useMonthPayments(all ? null : company.id, month);
  const [filter, setFilter] = useState<Filter>(FROM_URL[params.get('statut') ?? ''] ?? 'ALL');
  const [openId, setOpenId] = useState<string | null>(params.get('paiement'));

  const items = useMemo(() => [...(query.data?.items ?? [])].sort(byUrgency), [query.data]);
  const shown = items.filter((p) => matches(filter, p));
  const totals = query.data?.totals;
  const lateTenants = new Set(
    items.filter((p) => p.status === 'LATE').map((p) => p.lease.tenant.id),
  ).size;
  const goTo = (m: string) => {
    setFilter('ALL');
    router.replace(`${pathname}?mois=${m}${all ? `&${ALL_COMPANIES}` : ''}`, { scroll: false });
  };
  /** Une échéance d'une autre société s'ouvre dans le suivi de celle-ci. */
  const open = (p: PaymentListItem) => {
    const owner = p.company?.id ?? company.id;
    if (owner === company.id) return setOpenId(p.id);
    router.push(`/gestion/${owner}/paiements?mois=${month}&paiement=${p.id}`);
  };

  /** Action de la ligne (maquette : Relancer, Marquer comme reçu, Quittance). */
  const action = (p: PaymentListItem) => {
    if (p.status === 'PAID') {
      return (
        <a
          href={fileUrl(`/companies/${companyOf(p).id}/payments/${p.id}/receipt`)}
          download
          onClick={(e) => e.stopPropagation()}
          className="text-[13px] leading-5 font-semibold text-primary underline-offset-4 hover:underline"
        >
          {p.kind === 'RENT' ? 'Quittance' : 'Reçu'}
        </a>
      );
    }
    if (!canEdit(companyOf(p)))
      return <span className="text-[13px] font-semibold text-primary">Voir</span>;
    if (p.status === 'LATE' && remindedRecently(p)) {
      return (
        <span className="text-[13px] leading-5 text-muted-foreground">{remindedLabel(p)}</span>
      );
    }
    return (
      <span className="text-[13px] leading-5 font-semibold text-primary">
        {p.status === 'LATE' ? 'Relancer' : 'Marquer comme reçu'}
      </span>
    );
  };

  return (
    <>
      <PageHeader
        title="Suivi des paiements"
        description="La quittance part dès que le paiement est confirmé."
        action={
          <>
            <div className="flex h-10 items-center justify-between rounded-[10px] border bg-card">
              <button
                type="button"
                onClick={() => goTo(shiftMonth(month, -1))}
                className="flex size-10 items-center justify-center rounded-l-[10px] outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label="Mois précédent"
              >
                <ChevronLeft className="size-[18px]" strokeWidth={1.5} aria-hidden />
              </button>
              <span
                className="min-w-32 text-center text-[13px] leading-5 font-semibold"
                aria-live="polite"
              >
                {monthTitle(month)}
              </span>
              <button
                type="button"
                onClick={() => goTo(shiftMonth(month, 1))}
                className="flex size-10 items-center justify-center rounded-r-[10px] outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label="Mois suivant"
              >
                <ChevronRight className="size-[18px]" strokeWidth={1.5} aria-hidden />
              </button>
            </div>
            {all ? null : (
              <Button variant="outline" asChild>
                <a
                  href={fileUrl(`/companies/${company.id}/payments/export?month=${month}`)}
                  download
                >
                  Exporter
                </a>
              </Button>
            )}
          </>
        }
      />

      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !totals ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 md:gap-4">
            <Indicator
              label="Reçus"
              value={formatCents(totals.paidCents)}
              detail={plural(totals.byStatus.PAID, 'paiement confirmé', 'paiements confirmés')}
            />
            <Indicator
              label="En attente"
              value={formatCents(totals.remainingCents - totals.lateCents)}
              detail={`${plural(totals.byStatus.PENDING + totals.byStatus.PARTIAL, 'échéance', 'échéances')} à confirmer`}
            />
            <Indicator
              label="En retard"
              value={formatCents(totals.lateCents)}
              detail={lateTenants ? plural(lateTenants, 'locataire', 'locataires') : 'Aucun retard'}
            />
          </div>

          <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-2">
            {FILTERS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="h-10 rounded-full border bg-card px-4 text-[13px] leading-5 font-medium outline-none hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:border-[1.5px] aria-pressed:border-primary aria-pressed:text-primary"
              >
                {label} ({items.filter((p) => matches(value, p)).length})
              </button>
            ))}
          </div>

          {items.length === 0 ? (
            <EmptyState
              title={`Aucune échéance en ${monthTitle(month).toLowerCase()}`}
              description="Les loyers du mois apparaissent ici dès qu’un bail est en cours."
              action={
                <Button variant="outline" asChild>
                  <Link href={`/gestion/${company.id}/sites`}>Voir les box</Link>
                </Button>
              }
            />
          ) : shown.length === 0 ? (
            <p className="text-muted-foreground">Aucune échéance avec ce statut ce mois-ci.</p>
          ) : (
            <>
              {/* Téléphone et tablette : une carte par échéance. */}
              <ul className="flex flex-col gap-3 lg:hidden">
                {shown.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => open(p)}
                      className="flex w-full flex-col gap-3 rounded-card border bg-card p-4 text-left outline-none hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block font-semibold">{fullName(p.lease.tenant)}</span>
                          <span className="block text-[12px] leading-4 text-muted-foreground">
                            Box {p.lease.unit.reference} · {p.lease.unit.site.name}
                            {p.company ? ` · ${p.company.name}` : ''}
                          </span>
                        </span>
                        <span className="tabular shrink-0 font-medium">
                          {formatCents(p.amountDueCents)}
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-3">
                        <PaymentBadge payment={p} />
                        {action(p)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              {/* Ordinateur : le tableau de la maquette. */}
              <div className="hidden rounded-card border bg-card px-6 py-2 lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b text-[12px] leading-4 tracking-[0.06em] text-muted-foreground uppercase">
                      <th className="py-3 pr-4 font-medium">Locataire</th>
                      <th className="w-[200px] py-3 pr-4 font-medium">Box</th>
                      {/* « Toutes les sociétés » : la société à la place de l'échéance (maquette D / 02). */}
                      {all ? (
                        <th className="w-[140px] py-3 pr-4 font-medium">Société</th>
                      ) : (
                        <th className="w-[160px] py-3 pr-4 font-medium">Échéance</th>
                      )}
                      <th className="w-[120px] py-3 pr-4 font-medium">Mode</th>
                      <th className="w-[90px] py-3 pr-4 text-right font-medium">Montant</th>
                      <th className="w-[150px] py-3 pr-4 font-medium">Statut</th>
                      <th className="w-[170px] py-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => open(p)}
                        className="cursor-pointer border-b last:border-b-0 hover:bg-sand-soft/60"
                      >
                        <td className="py-3.5 pr-4">
                          {/* Le bouton rend la ligne accessible au clavier. */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              open(p);
                            }}
                            className="text-left font-semibold outline-none focus-visible:underline"
                          >
                            {fullName(p.lease.tenant)}
                          </button>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span className="block font-semibold">{p.lease.unit.reference}</span>
                          <span className="block text-[12px] leading-4 text-muted-foreground">
                            {p.lease.unit.site.name}
                          </span>
                        </td>
                        {all ? (
                          <td className="py-3.5 pr-4">{p.company?.name}</td>
                        ) : (
                          <td className="py-3.5 pr-4">
                            <span className="block">
                              {p.kind === 'RENT' ? 'Loyer' : 'Dépôt de garantie'}
                            </span>
                            <span className="block text-[12px] leading-4 text-muted-foreground">
                              dû le {formatShortDate(p.dueDate)}
                            </span>
                          </td>
                        )}
                        <td className="py-3.5 pr-4">{modeOf(p)}</td>
                        <td className="tabular py-3.5 pr-4 text-right">
                          {formatCents(p.amountDueCents)}
                        </td>
                        <td className="py-3.5 pr-4">
                          <PaymentBadge payment={p} />
                        </td>
                        <td className="py-3.5 text-right">{action(p)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <p className="text-[12px] leading-4 text-muted-foreground">
            Chèques, espèces et virements : confirmez chaque paiement avec « Marquer comme reçu ».
            Les relances partent seules à 5, 15 et 30 jours de retard.
          </p>
        </>
      )}

      <PaymentSheet paymentId={openId} onOpenChange={(open) => !open && setOpenId(null)} />
    </>
  );
}
