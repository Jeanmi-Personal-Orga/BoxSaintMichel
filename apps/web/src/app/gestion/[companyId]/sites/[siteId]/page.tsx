'use client';

import { DocumentRequirements } from '@/components/sites/document-requirements';
import type { Unit } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Globe,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { ImportDialog } from '@/components/sites/import-dialog';
import { SiteFormSheet } from '@/components/sites/site-form';
import { SitePlan } from '@/components/sites/site-plan';
import { UnitCountBadges } from '@/components/sites/unit-counts';
import { UnitFormSheet } from '@/components/sites/unit-form';
import { UnitSheet } from '@/components/sites/unit-sheet';
import { UnitsList } from '@/components/sites/units-list';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { useSite, useUnits, useVisitSettings } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

type StatusFilter = 'ALL' | Unit['status'];
const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tous' },
  { value: 'FREE', label: 'Libres' },
  { value: 'PENDING', label: 'En attente' },
  { value: 'OCCUPIED', label: 'Occupés' },
];
/** A2 avant A10 : tri naturel des références. */
const byReference = (a: Unit, b: Unit) =>
  a.reference.localeCompare(b.reference, 'fr', { numeric: true, sensitivity: 'base' });

export default function SitePage() {
  const { siteId } = useParams<{ siteId: string }>();
  const { company } = useCompany();
  const router = useRouter();
  const queryClient = useQueryClient();
  const site = useSite(company.id, siteId);
  const visitSettings = useVisitSettings(company.id, siteId);
  const units = useUnits(company.id, siteId);
  const editable = canEdit(company);

  const [view, setView] = useState<'list' | 'plan'>('list');
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [openUnit, setOpenUnit] = useState<string | null>(null);
  const [panel, setPanel] = useState<'site' | 'unit' | 'import' | 'delete' | null>(null);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...(units.data ?? [])]
      .filter((u) => filter === 'ALL' || u.status === filter)
      .filter((u) => !term || u.reference.toLowerCase().includes(term))
      .sort(byReference);
  }, [units.data, filter, search]);

  const back = (
    <Link
      href={`/gestion/${company.id}/sites`}
      className="inline-flex items-center gap-1.5 text-[13px] text-primary hover:underline"
    >
      <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
      Tous les sites
    </Link>
  );

  if (site.isError) {
    return (
      <>
        {back}
        <ErrorState error={site.error} onRetry={() => void site.refetch()} />
      </>
    );
  }
  if (!site.data) return <LoadingBlock />;
  const s = site.data;

  return (
    <>
      <div className="flex flex-col gap-4">
        {back}
        <PageHeader
          title={s.name}
          description={s.address}
          action={
            editable ? (
              <>
                <Button variant="outline" onClick={() => setPanel('site')}>
                  <Pencil aria-hidden strokeWidth={1.5} />
                  Modifier le site
                </Button>
                {company.role === 'OWNER' ? (
                  <Button
                    variant="outline"
                    onClick={() => setPanel('delete')}
                    aria-label="Supprimer le site"
                  >
                    <Trash2 aria-hidden strokeWidth={1.5} />
                    <span className="md:sr-only">Supprimer le site</span>
                  </Button>
                ) : null}
              </>
            ) : null
          }
        />
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <UnitCountBadges counts={s.unitCounts} />
          <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            {s.rentalMode === 'DIRECT' ? 'Location directe' : 'Demande de réservation'}
            {s.isPublic ? (
              <span className="inline-flex items-center gap-1 text-primary">
                · <Globe className="size-3.5" strokeWidth={1.5} aria-hidden /> Page publique en
                ligne
              </span>
            ) : (
              ' · Page publique hors ligne'
            )}
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="units-title">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <h2
            id="units-title"
            className="font-serif text-[22px] leading-7 lg:text-[28px] lg:leading-9"
          >
            Box
          </h2>
          {editable && units.data && units.data.length > 0 ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => setPanel('import')}>
                <Upload aria-hidden strokeWidth={1.5} />
                Importer des box
              </Button>
              <Button onClick={() => setPanel('unit')}>
                <Plus aria-hidden />
                Ajouter un box
              </Button>
            </div>
          ) : null}
        </div>

        {units.isError ? (
          <ErrorState error={units.error} onRetry={() => void units.refetch()} />
        ) : !units.data ? (
          <LoadingBlock />
        ) : units.data.length === 0 ? (
          <EmptyState
            title="Aucun box"
            description={
              editable
                ? 'Ce site n’a pas encore de box. Ajoutez-les un par un ou importez un fichier Excel.'
                : 'Ce site n’a pas encore de box.'
            }
            action={
              editable ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button onClick={() => setPanel('import')}>
                    <Upload aria-hidden strokeWidth={1.5} />
                    Importer des box
                  </Button>
                  <Button variant="outline" onClick={() => setPanel('unit')}>
                    Ajouter un box
                  </Button>
                </div>
              ) : null
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative sm:w-56">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                  <Input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher un box"
                    aria-label="Rechercher un box par sa référence"
                    className="pl-9"
                  />
                </div>
                <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-2">
                  {FILTERS.map((f) => (
                    <Button
                      key={f.value}
                      size="sm"
                      variant={filter === f.value ? 'default' : 'outline'}
                      aria-pressed={filter === f.value}
                      onClick={() => setFilter(f.value)}
                      className={filter === f.value ? '' : 'border-border'}
                    >
                      {f.label}
                    </Button>
                  ))}
                </div>
              </div>
              <Tabs value={view} onValueChange={(v) => setView(v as 'list' | 'plan')}>
                <TabsList aria-label="Affichage des box">
                  <TabsTrigger value="list">
                    <List aria-hidden strokeWidth={1.5} />
                    Liste
                  </TabsTrigger>
                  <TabsTrigger value="plan">
                    <LayoutGrid aria-hidden strokeWidth={1.5} />
                    Plan
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            {shown.length === 0 ? (
              <EmptyState
                title="Aucun box ne correspond"
                description="Changez le filtre ou la recherche pour voir les autres box."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFilter('ALL');
                      setSearch('');
                    }}
                  >
                    Voir tous les box
                  </Button>
                }
              />
            ) : view === 'list' ? (
              <UnitsList units={shown} onOpen={(u) => setOpenUnit(u.id)} />
            ) : (
              <SitePlan units={shown} onOpen={(u) => setOpenUnit(u.id)} />
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="documents-title">
        <div className="flex flex-col gap-1">
          <h2
            id="documents-title"
            className="font-serif text-[22px] leading-7 lg:text-[28px] lg:leading-9"
          >
            Pièces demandées aux candidats
          </h2>
          <p className="text-[13px] text-muted-foreground">
            Les candidats les déposent depuis leur espace ; vous les validez ou les redemandez
            depuis la demande.
          </p>
        </div>
        <DocumentRequirements companyId={company.id} siteId={siteId} editable={editable} />
      </section>

      <section
        className="flex flex-col gap-3 rounded-card border bg-card p-5 md:flex-row md:items-center"
        aria-labelledby="location-title"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="location-title" className="font-serif text-[22px] leading-7">
            Location et visites
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {s.rentalMode === 'DIRECT' ? 'Location directe' : 'Demande de réservation'} ·{' '}
            {visitSettings.data?.isEnabled
              ? 'visites proposées sur la page publique'
              : 'sans visite'}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href={`/gestion/${company.id}/sites/${siteId}/location`}>
            {editable ? 'Régler la location et les visites' : 'Voir les réglages'}
          </Link>
        </Button>
      </section>

      <UnitSheet unitId={openUnit} onOpenChange={(open) => !open && setOpenUnit(null)} />
      {editable ? (
        <>
          <SiteFormSheet
            companyId={company.id}
            site={s}
            open={panel === 'site'}
            onOpenChange={(o) => setPanel(o ? 'site' : null)}
          />
          <UnitFormSheet
            companyId={company.id}
            siteId={s.id}
            open={panel === 'unit'}
            onOpenChange={(o) => setPanel(o ? 'unit' : null)}
          />
          <ImportDialog
            companyId={company.id}
            siteId={s.id}
            open={panel === 'import'}
            onOpenChange={(o) => setPanel(o ? 'import' : null)}
          />
          <ConfirmDialog
            open={panel === 'delete'}
            onOpenChange={(o) => setPanel(o ? 'delete' : null)}
            title={`Supprimer le site ${s.name} ?`}
            description={`Ses ${s.unitCounts.total} box et l’historique de leurs baux terminés seront supprimés. Leurs documents restent dans ceux de la société. Ce n’est pas possible tant qu’un bail est en cours.`}
            confirmLabel="Supprimer le site"
            onConfirm={async () => {
              await api(`/companies/${company.id}/sites/${s.id}`, { method: 'DELETE' });
              queryClient.removeQueries({ queryKey: ['companies', company.id, 'sites', s.id] });
              await queryClient.invalidateQueries({ queryKey: ['companies', company.id, 'sites'] });
              toast.success(`Site « ${s.name} » supprimé.`);
              router.push(`/gestion/${company.id}/sites`);
            }}
          />
        </>
      ) : null}
    </>
  );
}
