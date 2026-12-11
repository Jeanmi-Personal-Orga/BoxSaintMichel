'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { LocationSettings } from '@/components/sites/location-settings';
import { useSite, useVisitSettings } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

/** « Location et visites » d'un site (maquettes « Web / G / 03 et 04 »). */
export default function LocationPage() {
  const { siteId } = useParams<{ siteId: string }>();
  const { company } = useCompany();
  const site = useSite(company.id, siteId);
  const settings = useVisitSettings(company.id, siteId);
  const failed = site.error ?? settings.error;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Fil d’Ariane" className="flex items-center gap-1.5 text-[13px]">
        <Link
          href={`/gestion/${company.id}/sites/${siteId}`}
          className="text-primary hover:underline"
        >
          {site.data?.name ?? 'Site'}
        </Link>
        <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
        <span className="text-muted-foreground">Location et visites</span>
      </nav>
      {failed ? (
        <ErrorState
          error={failed}
          onRetry={() => {
            void site.refetch();
            void settings.refetch();
          }}
        />
      ) : !site.data || !settings.data ? (
        <LoadingBlock />
      ) : (
        <LocationSettings
          key={`${site.data.rentalMode}-${JSON.stringify(settings.data)}`}
          companyId={company.id}
          companyName={company.name}
          site={site.data}
          settings={settings.data}
          editable={canEdit(company)}
        />
      )}
    </div>
  );
}
