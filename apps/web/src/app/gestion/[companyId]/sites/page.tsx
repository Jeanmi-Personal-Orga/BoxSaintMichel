'use client';

import { Globe, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { SiteFormSheet } from '@/components/sites/site-form';
import { UnitCountBadges } from '@/components/sites/unit-counts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useSites } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

export default function SitesPage() {
  const { company } = useCompany();
  const router = useRouter();
  const sites = useSites(company.id);
  const [creating, setCreating] = useState(false);
  const editable = canEdit(company);

  const addButton = editable ? (
    <Button onClick={() => setCreating(true)}>
      <Plus aria-hidden />
      Ajouter un site
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title="Sites et box"
        description={
          sites.data
            ? `${sites.data.length} site${sites.data.length > 1 ? 's' : ''} · ${sites.data.reduce((n, s) => n + s.unitCounts.total, 0)} box`
            : undefined
        }
        action={sites.data?.length ? addButton : null}
      />
      {sites.isError ? (
        <ErrorState error={sites.error} onRetry={() => void sites.refetch()} />
      ) : !sites.data ? (
        <LoadingBlock />
      ) : sites.data.length === 0 ? (
        <EmptyState
          title="Aucun site"
          description={
            editable
              ? 'Ajoutez votre premier site pour y ranger vos box.'
              : 'Cette société n’a pas encore de site. Le propriétaire ou le gestionnaire peut en ajouter.'
          }
          action={addButton}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {sites.data.map((site) => (
            <li key={site.id}>
              <Link
                href={`/gestion/${company.id}/sites/${site.id}`}
                className="group block h-full rounded-lg focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <Card className="h-full gap-4 transition-colors group-hover:border-primary/40">
                  <CardHeader className="gap-1">
                    <CardTitle className="font-serif text-[22px] leading-7 font-normal">
                      {site.name}
                    </CardTitle>
                    <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground">
                      <MapPin className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
                      {site.address}
                    </p>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <p className="text-[13px] text-muted-foreground">
                      {site.unitCounts.total} box ·{' '}
                      {site.rentalMode === 'DIRECT' ? 'Location directe' : 'Demande de réservation'}
                      {site.isPublic ? (
                        <span className="ml-2 inline-flex items-center gap-1 text-primary">
                          <Globe className="size-3.5" strokeWidth={1.5} aria-hidden />
                          Page publique en ligne
                        </span>
                      ) : null}
                    </p>
                    <UnitCountBadges counts={site.unitCounts} />
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <SiteFormSheet
        companyId={company.id}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(site) => router.push(`/gestion/${company.id}/sites/${site.id}`)}
      />
    </>
  );
}
