'use client';

import type { Application } from '@loumybox/shared';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ApplicationSheet } from '@/components/applications/application-sheet';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatShortDate, timeLeft } from '@/lib/format';
import { APPLICATION_STATUS, fullName } from '@/lib/labels';
import { useApplications, useSites, useVisits } from '@/lib/queries';
import { useCompany } from '@/lib/session';
import { isOpenVisit } from '@/lib/visits';
import { VisitsPanel } from '@/components/visits/visits-panel';

type Filter = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CLOSED' | 'ALL';
const FILTERS: { value: Filter; label: string; match: (a: Application) => boolean }[] = [
  { value: 'PENDING', label: 'En attente', match: (a) => a.status === 'PENDING' },
  { value: 'ACCEPTED', label: 'Acceptées', match: (a) => a.status === 'ACCEPTED' },
  { value: 'REJECTED', label: 'Refusées', match: (a) => a.status === 'REJECTED' },
  {
    value: 'CLOSED',
    label: 'Annulées ou expirées',
    match: (a) => a.status === 'CANCELLED' || a.status === 'EXPIRED',
  },
  { value: 'ALL', label: 'Toutes', match: () => true },
];

const EMPTY: Record<Filter, string> = {
  PENDING: 'Aucune demande en attente. Les nouvelles demandes apparaîtront ici.',
  ACCEPTED: 'Aucune demande acceptée pour l’instant.',
  REJECTED: 'Aucune demande refusée.',
  CLOSED: 'Aucune demande annulée par un candidat ni expirée sans réponse.',
  ALL: 'Aucune demande pour l’instant. Les demandes arrivent depuis la page publique de vos sites.',
};

/** Ce qu'il reste à faire, ou ce qui s'est passé : « expire dans 3 jours », « acceptée le … ». */
function When({ a }: { a: Application }) {
  if (a.status === 'PENDING' && a.expiresAt) {
    return <>Expire {timeLeft(a.expiresAt)}</>;
  }
  return <>Envoyée le {formatShortDate(a.createdAt)}</>;
}

export default function ApplicationsPage() {
  const { company } = useCompany();
  const applications = useApplications(company.id);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const visits = useVisits(company.id);
  const sites = useSites(company.id);
  const oneSite = sites.data?.length === 1 ? sites.data[0] : null;
  const [filter, setFilter] = useState<Filter>('PENDING');
  // L'onglet des visites et la visite ouverte sont dans l'adresse : liens des emails.
  const onVisits = params.get('onglet') === 'visites';
  const openVisit = (id: string | null) =>
    router.replace(`${pathname}?onglet=visites${id ? `&visite=${id}` : ''}`, { scroll: false });
  const showFilter = (value: Filter) => {
    setFilter(value);
    if (onVisits) router.replace(pathname, { scroll: false });
  };
  const toVisit = (visits.data ?? []).filter((v) => v.status === 'TO_CONFIRM').length;
  const upcoming = (visits.data ?? []).filter((v) => isOpenVisit(v.status)).length;

  // La demande ouverte est dans l'adresse (?demande=…) : lien direct depuis une fiche ou un email.
  const openId = params.get('demande');
  const open = (id: string | null) =>
    router.replace(id ? `${pathname}?demande=${id}` : pathname, { scroll: false });
  const selected = applications.data?.find((a) => a.id === openId) ?? null;

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [f.value, (applications.data ?? []).filter(f.match).length]),
      ) as Record<Filter, number>,
    [applications.data],
  );
  const shown = (applications.data ?? []).filter(FILTERS.find((f) => f.value === filter)!.match);

  return (
    <>
      <PageHeader
        title="Demandes et visites"
        action={
          onVisits ? (
            <Button variant="outline" asChild>
              <Link
                href={`/gestion/${company.id}/sites${oneSite ? `/${oneSite.id}/location` : ''}`}
              >
                Régler les visites
              </Link>
            </Button>
          ) : null
        }
        description={
          onVisits
            ? toVisit > 0
              ? `${toVisit} visite${toVisit > 1 ? 's' : ''} à confirmer`
              : upcoming > 0
                ? `${upcoming} visite${upcoming > 1 ? 's' : ''} à venir`
                : 'Aucune visite à venir'
            : applications.data
              ? counts.PENDING > 0
                ? `${counts.PENDING} demande${counts.PENDING > 1 ? 's' : ''} en attente de réponse`
                : 'Aucune demande en attente'
              : undefined
        }
      />
      {applications.isError ? (
        <ErrorState error={applications.error} onRetry={() => void applications.refetch()} />
      ) : !applications.data ? (
        <LoadingBlock />
      ) : (
        <div className="flex flex-col gap-4">
          <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Button
                key={f.value}
                size="sm"
                variant={!onVisits && filter === f.value ? 'default' : 'outline'}
                aria-pressed={!onVisits && filter === f.value}
                onClick={() => showFilter(f.value)}
              >
                {f.label}
                <span className="tabular opacity-70">{counts[f.value]}</span>
              </Button>
            ))}
            <Button
              size="sm"
              variant={onVisits ? 'default' : 'outline'}
              aria-pressed={onVisits}
              onClick={() => openVisit(null)}
            >
              Visites
              <span className="tabular opacity-70">{toVisit}</span>
            </Button>
          </div>
          {onVisits ? (
            <VisitsPanel openId={params.get('visite')} onOpen={openVisit} />
          ) : shown.length === 0 ? (
            <EmptyState title="Aucune demande" description={EMPTY[filter]} />
          ) : (
            <>
              <ul className="flex flex-col gap-2 lg:hidden">
                {shown.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => open(a.id)}
                      className="flex w-full items-center gap-4 rounded-card border bg-card p-4 text-left hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="font-medium">{fullName(a.tenant)}</span>
                        <span className="text-[13px] text-muted-foreground">
                          Box {a.unit.reference} · <When a={a} />
                        </span>
                      </span>
                      <StatusBadge tone={APPLICATION_STATUS[a.status].tone}>
                        {APPLICATION_STATUS[a.status].label}
                      </StatusBadge>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden rounded-card border bg-card lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {['Candidat', 'Box', 'Envoyée le', 'Échéance', 'Statut'].map((h, i) => (
                        <TableHead
                          key={h}
                          className={`h-11 text-xs font-medium tracking-wide text-muted-foreground uppercase ${i === 0 ? 'pl-6' : ''}`}
                        >
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((a) => (
                      <TableRow key={a.id} className="cursor-pointer" onClick={() => open(a.id)}>
                        <TableCell className="pl-6">
                          <button
                            type="button"
                            className="font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                            onClick={(event) => {
                              event.stopPropagation();
                              open(a.id);
                            }}
                          >
                            {fullName(a.tenant)}
                          </button>
                        </TableCell>
                        <TableCell>
                          {a.unit.reference}
                          <span className="ml-2 text-[13px] text-muted-foreground">
                            {a.unit.site.name}
                          </span>
                        </TableCell>
                        <TableCell className="tabular">{formatShortDate(a.createdAt)}</TableCell>
                        <TableCell>
                          {a.status === 'PENDING' && a.expiresAt
                            ? `Expire ${timeLeft(a.expiresAt)}`
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={APPLICATION_STATUS[a.status].tone}>
                            {APPLICATION_STATUS[a.status].label}
                          </StatusBadge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      )}
      <ApplicationSheet application={selected} onOpenChange={(o) => !o && open(null)} />
    </>
  );
}
