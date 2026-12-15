'use client';

import {
  COMPANY_ROLE_LABELS,
  type CompanyOverview,
  type CompanyRole,
  ROLE_LABELS,
} from '@loumybox/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { InviteDialog } from '@/components/companies/invite-dialog';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { initials } from '@/lib/candidate';
import { formatDate } from '@/lib/format';

/** Ce que chaque rôle peut faire, sous le nom du membre (maquette « Web / Navigation / 03 »). */
const ROLE_HINTS: Record<CompanyRole, string> = {
  OWNER: 'Gère la société et ses associés',
  MANAGER: 'Gère les box, les locataires et les loyers',
  PARTNER: 'Voit les revenus et l’occupation',
};
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * « Sociétés » (maquette « Web / Navigation / 03 », W21) : chaque société de l'utilisateur, son
 * adresse email dédiée, ses sites et box, ses membres ; « Ajouter une société » ouvre la prise en
 * main d'une nouvelle société.
 */
export default function CompaniesPage() {
  const query = useQuery({
    queryKey: ['me', 'companies'],
    queryFn: ({ signal }) => api<{ items: CompanyOverview[] }>('/me/companies', { signal }),
  });
  return (
    <>
      <PageHeader
        title="Sociétés"
        description="Chaque société a ses baux, ses quittances et ses associés."
        action={
          <Button asChild>
            <Link href="/gestion/prise-en-main?nouvelle=1">Ajouter une société</Link>
          </Button>
        }
      />
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <LoadingBlock lines={6} />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {query.data.items.map((c) => (
            <CompanyCard key={c.id} company={c} />
          ))}
        </div>
      )}
    </>
  );
}

function CompanyCard({ company: c }: { company: CompanyOverview }) {
  return (
    <section
      aria-labelledby={`societe-${c.id}`}
      className="flex flex-col gap-5 rounded-card border bg-card p-5 md:p-6"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`societe-${c.id}`} className="font-serif text-[28px] leading-9">
          <Link href={`/gestion/${c.id}`} className="hover:underline">
            {c.name}
          </Link>
        </h2>
        <p className="text-[13px] text-muted-foreground">Vous êtes {COMPANY_ROLE_LABELS[c.role]}</p>
      </div>
      <dl className="divide-y text-[14px] leading-5">
        <Row label="Adresse email dédiée">{c.inboundEmail ?? '—'}</Row>
        <Row label="Siège">{c.address ?? <Muted>Non renseigné</Muted>}</Row>
        <Row label={c.sites.length > 1 ? 'Sites' : 'Site'}>
          {c.sites.length ? c.sites.map((s) => s.name).join(', ') : <Muted>Aucun site</Muted>}
        </Row>
        <Row label="Box">
          {c.units.total ? (
            `${plural(c.units.total, 'box', 'box')} · ${plural(c.units.occupied, 'occupé', 'occupés')}`
          ) : (
            <Muted>Aucun box</Muted>
          )}
        </Row>
      </dl>
      <div className="flex flex-col gap-3">
        <h3 className="text-[12px] leading-4 font-medium tracking-[0.06em] text-muted-foreground uppercase">
          Membres
        </h3>
        {c.members.length === 0 && c.invitations.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">Aucun associé pour l’instant.</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {c.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold">
                {initials(m.firstName, m.lastName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[14px] leading-5 font-semibold">
                  {m.firstName} {m.lastName}
                </span>
                <span className="text-[12px] leading-4 text-muted-foreground">
                  {ROLE_HINTS[m.role]}
                </span>
              </span>
              <span className="rounded-full bg-background px-2.5 py-1 text-[12px] leading-4 font-medium">
                {m.role === 'PARTNER' ? 'Lecture seule' : ROLE_LABELS[m.role]}
              </span>
            </li>
          ))}
          {c.invitations.map((i) => (
            <li key={i.id} className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed text-[12px] text-muted-foreground">
                @
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] leading-5 font-semibold">{i.email}</span>
                <span className="text-[12px] leading-4 text-muted-foreground">
                  Invitation envoyée · valable jusqu’au {formatDate(i.expiresAt)}
                </span>
              </span>
              <span className="rounded-full bg-background px-2.5 py-1 text-[12px] leading-4 font-medium">
                {ROLE_LABELS[i.role]}
              </span>
            </li>
          ))}
        </ul>
        {c.role === 'OWNER' ? <InviteDialog companyId={c.id} companyName={c.name} /> : null}
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <span className="font-normal text-muted-foreground">{children}</span>
);
