'use client';

import type { TenantListItem } from '@loumybox/shared';
import { ChevronRight, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { TenantFormSheet } from '@/components/tenants/tenant-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fullName } from '@/lib/labels';
import { useTenants } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

/** Sans accents ni majuscules, pour chercher « Leroy » en tapant « leroy » ou « Éloïse » en « eloise ». */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function LeaseBadge({ t }: { t: TenantListItem }) {
  return t.activeLeases > 0 ? (
    <StatusBadge tone="libre">
      {t.activeLeases} box loué{t.activeLeases > 1 ? 's' : ''}
    </StatusBadge>
  ) : (
    <StatusBadge tone="occupe">Aucun bail en cours</StatusBadge>
  );
}

export default function TenantsPage() {
  const { company } = useCompany();
  const router = useRouter();
  const tenants = useTenants(company.id);
  const editable = canEdit(company);
  const [creating, setCreating] = useState(false);
  // Recherche lancée depuis l'en-tête : /locataires?q=…
  const initial = useSearchParams().get('q') ?? '';
  const [search, setSearch] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setSearch(initial);
  }

  const shown = useMemo(() => {
    const term = fold(search.trim());
    return (tenants.data ?? []).filter(
      (t) => !term || fold(`${t.firstName} ${t.lastName} ${t.email}`).includes(term),
    );
  }, [tenants.data, search]);

  const href = (t: TenantListItem) => `/gestion/${company.id}/locataires/${t.id}`;
  const addButton = editable ? (
    <Button onClick={() => setCreating(true)}>
      <Plus aria-hidden />
      Ajouter un locataire
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title="Locataires"
        description={
          tenants.data
            ? `${tenants.data.length} locataire${tenants.data.length > 1 ? 's' : ''}`
            : undefined
        }
        action={tenants.data?.length ? addButton : null}
      />
      {tenants.isError ? (
        <ErrorState error={tenants.error} onRetry={() => void tenants.refetch()} />
      ) : !tenants.data ? (
        <LoadingBlock />
      ) : tenants.data.length === 0 ? (
        <EmptyState
          title="Aucun locataire"
          description={
            editable
              ? 'Ajoutez vos locataires actuels, ou acceptez une demande : le candidat devient locataire.'
              : 'Cette société n’a pas encore de locataire.'
          }
          action={addButton}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="relative sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un locataire"
              aria-label="Rechercher un locataire par son nom ou son email"
              className="pl-9"
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState
              title="Aucun locataire ne correspond"
              description="Vérifiez l’orthographe, ou cherchez par l’adresse email."
              action={
                <Button variant="outline" onClick={() => setSearch('')}>
                  Voir tous les locataires
                </Button>
              }
            />
          ) : (
            <>
              <ul className="flex flex-col gap-2 lg:hidden">
                {shown.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={href(t)}
                      className="flex items-center gap-4 rounded-card border bg-card p-4 hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="font-medium">{fullName(t)}</span>
                        <span className="truncate text-[13px] text-muted-foreground">
                          {t.email}
                        </span>
                      </span>
                      <LeaseBadge t={t} />
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden rounded-card border bg-card lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {['Locataire', 'Email', 'Téléphone', 'Bail'].map((h, i) => (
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
                    {shown.map((t) => (
                      <TableRow
                        key={t.id}
                        className="cursor-pointer"
                        onClick={() => router.push(href(t))}
                      >
                        <TableCell className="pl-6">
                          <Link
                            href={href(t)}
                            className="font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                          >
                            {fullName(t)}
                          </Link>
                          {t.isProfessional ? (
                            <span className="ml-2 text-[13px] text-muted-foreground">Pro</span>
                          ) : null}
                        </TableCell>
                        <TableCell>{t.email}</TableCell>
                        <TableCell className="tabular">{t.phone ?? '—'}</TableCell>
                        <TableCell>
                          <LeaseBadge t={t} />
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
      <TenantFormSheet
        companyId={company.id}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(t) => router.push(`/gestion/${company.id}/locataires/${t.id}`)}
      />
    </>
  );
}
