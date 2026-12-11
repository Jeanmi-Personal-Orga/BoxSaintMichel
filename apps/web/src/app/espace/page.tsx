'use client';

import type { CandidateApplication } from '@loumybox/shared';
import { DOCUMENT_TYPE_LABELS } from '@loumybox/shared';
import { AlertCircle, Check, FileText } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { PortalHome } from '@/components/portal/portal-home';
import { TrackCard } from '@/components/tenant-space/track-card';
import { VisitsCard } from '@/components/tenant-space/visits-card';
import { Button } from '@/components/ui/button';
import { canSendDocuments, documentRows, initials, mainApplication } from '@/lib/candidate';
import { formatDate } from '@/lib/format';
import { APPLICATION_STATUS } from '@/lib/labels';
import { hasPortal } from '@/lib/portal';
import { useCandidateApplications, useTenantLeases } from '@/lib/queries';
import { useMe } from '@/lib/session';

/**
 * « Mon box » : le portail dès qu'un bail est actif (W11) ; avant, le suivi de la demande en
 * cours, le contact du propriétaire et les autres demandes.
 */
export default function TenantHome() {
  const me = useMe();
  const leases = useTenantLeases();
  if (leases.isPending) {
    return (
      <main className="mx-auto max-w-[1100px] px-2 py-8 lg:px-8">
        <LoadingBlock lines={5} />
      </main>
    );
  }
  if (hasPortal(leases.data)) {
    return (
      <Suspense>
        <PortalHome leases={leases.data!} firstName={me.data?.firstName} />
      </Suspense>
    );
  }
  return <CandidateHome />;
}

function CandidateHome() {
  const me = useMe();
  const applications = useCandidateApplications();
  const items = applications.data;
  const main = items ? mainApplication(items) : null;
  const others = items?.filter((a) => a.id !== main?.id) ?? [];

  return (
    <main className="mx-auto flex max-w-[1100px] flex-col gap-6 px-2 py-8 lg:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[36px] leading-[44px]">
          Bonjour{me.data ? ` ${me.data.firstName}` : ''}
        </h1>
        {main ? (
          <p className="text-[13px] leading-5 text-muted-foreground">
            Votre {main.lease?.status === 'ACTIVE' ? 'box' : 'demande'} pour {main.unit.site.name}
          </p>
        ) : null}
      </div>

      {applications.isError ? (
        <ErrorState error={applications.error} onRetry={() => void applications.refetch()} />
      ) : !items ? (
        <LoadingBlock lines={5} />
      ) : !main ? (
        <div className="flex flex-col gap-4">
          <VisitsCard />
          <EmptyState
            title="Aucune demande pour l’instant"
            description="Choisissez un box libre sur la page d’un site Loumybox : votre demande apparaîtra ici, avec ses étapes jusqu’au code d’accès."
          />
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <TrackCard key={main.id} application={main} />
          <aside className="flex flex-col gap-4">
            <VisitsCard />
            <OwnerCard application={main} />
            {main.documents.asked.length > 0 &&
            (canSendDocuments(main) || main.documents.items.length > 0) ? (
              <DocumentsCard application={main} />
            ) : null}
            {others.length > 0 ? <OtherApplications items={others} /> : null}
          </aside>
        </div>
      )}
    </main>
  );
}

function OwnerCard({ application: a }: { application: CandidateApplication }) {
  const contact = a.company.contact;
  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card p-5">
      <h2 className="text-[18px] leading-6 font-semibold">Votre propriétaire</h2>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold">
          {contact
            ? initials(...(contact.name.split(' ', 2) as [string, string]))
            : a.company.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14px] leading-5 font-semibold">
            {contact?.name ?? a.company.name}
          </span>
          <span className="truncate text-[12px] leading-4 text-muted-foreground">
            {a.company.name}
            {contact ? ` · ${contact.email}` : ''}
          </span>
        </span>
      </div>
      {contact ? (
        <Button variant="outline" asChild>
          <a
            href={`mailto:${contact.email}?subject=${encodeURIComponent(`Box ${a.unit.reference} · ${a.unit.site.name}`)}`}
          >
            Écrire au propriétaire
          </a>
        </Button>
      ) : null}
    </section>
  );
}

function OtherApplications({ items }: { items: CandidateApplication[] }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border bg-card p-5">
      <h2 className="text-[18px] leading-6 font-semibold">Vos autres demandes</h2>
      <ul className="flex flex-col">
        {items.map((a) => (
          <li
            key={a.id}
            className="flex items-center justify-between gap-3 border-b py-2.5 last:border-b-0"
          >
            <span className="flex flex-col">
              <span className="text-[13px] leading-5 font-medium">
                Box {a.unit.reference} · {a.unit.site.name}
              </span>
              <span className="text-[12px] leading-4 text-muted-foreground">
                Envoyée le {formatDate(a.createdAt)}
              </span>
            </span>
            <StatusBadge tone={APPLICATION_STATUS[a.status].tone}>
              {APPLICATION_STATUS[a.status].label}
            </StatusBadge>
          </li>
        ))}
      </ul>
      <Link
        href={`/sites/${items[0]!.unit.site.publicSlug}`}
        className="text-[13px] font-semibold text-primary hover:underline"
      >
        Voir les box libres
      </Link>
    </section>
  );
}

/** « Pièces transmises » (maquette E / 07) : état de chaque pièce demandée, lien vers le dépôt. */
function DocumentsCard({ application: a }: { application: CandidateApplication }) {
  const rows = documentRows(a);
  const label = {
    validated: 'validée',
    pending: 'envoyée',
    missing: 'à envoyer',
    requested: 'à renvoyer',
  } as const;
  return (
    <section className="flex flex-col gap-3 rounded-card border bg-card p-5">
      <h2 className="text-[18px] leading-6 font-semibold">Pièces transmises</h2>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => {
          const Icon =
            r.state === 'requested' ? AlertCircle : r.state === 'missing' ? FileText : Check;
          return (
            <li key={r.type} className="flex items-center gap-3 text-[13px] leading-5">
              <Icon
                className={
                  r.state === 'requested'
                    ? 'size-4 text-status-impaye'
                    : r.state === 'missing'
                      ? 'size-4 text-muted-foreground'
                      : 'size-4 text-status-libre'
                }
                aria-hidden
              />
              <span className="flex-1">{DOCUMENT_TYPE_LABELS[r.type]}</span>
              <span className="text-[12px] text-muted-foreground">{label[r.state]}</span>
            </li>
          );
        })}
      </ul>
      {canSendDocuments(a) ? (
        <Link
          href={`/espace/demandes/${a.id}/pieces`}
          className="text-[13px] font-semibold text-primary hover:underline"
        >
          {rows.some((r) => r.state === 'missing' || r.state === 'requested')
            ? 'Envoyer mes pièces'
            : 'Gérer mes pièces'}
        </Link>
      ) : null}
    </section>
  );
}
