'use client';

import type { Unit } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge, UNIT_STATUS } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { formatCents, formatDate } from '@/lib/format';
import { useUnit } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';
import { UnitFormSheet } from './unit-form';

const LEASE_STATUS = {
  DRAFT: 'Bail en préparation',
  ACTIVE: 'Bail en cours',
  ENDED: 'Bail terminé',
} as const;

export function AccessCode({ companyId, unit }: { companyId: string; unit: Unit }) {
  const [code, setCode] = useState<string | null>(null);
  const reveal = useMutation({
    mutationFn: () =>
      api<{ accessCode: string }>(`/companies/${companyId}/units/${unit.id}/access-code`),
    onSuccess: (r) => setCode(r.accessCode),
    onError: (e) => toast.error(e.message),
  });
  if (!unit.hasAccessCode)
    return <span className="text-muted-foreground">Aucun code enregistré</span>;
  if (code) return <span className="tabular font-medium tracking-widest">{code}</span>;
  return (
    <Button
      variant="link"
      className="h-auto p-0"
      onClick={() => reveal.mutate()}
      disabled={reveal.isPending}
    >
      <Eye aria-hidden strokeWidth={1.5} />
      Afficher le code
    </Button>
  );
}

/** Résumé d'un box ouvert depuis la liste ou le plan. La fiche complète arrive avec W4. */
export function UnitSheet({
  unitId,
  onOpenChange,
}: {
  unitId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { company } = useCompany();
  const editable = canEdit(company);
  const query = useUnit(company.id, unitId);
  const unit = query.data;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const rows: [string, React.ReactNode][] = unit
    ? [
        [
          'Loyer mensuel',
          <span key="r" className="tabular">
            {formatCents(unit.monthlyRentCents)}
          </span>,
        ],
        [
          'Dépôt de garantie',
          <span key="d" className="tabular">
            {unit.depositCents ? formatCents(unit.depositCents) : 'Aucun'}
          </span>,
        ],
        ['Surface', unit.areaM2 ? `${String(unit.areaM2).replace('.', ',')} m²` : 'Non renseignée'],
        ['Site', unit.site.name],
      ]
    : [];

  return (
    <>
      <Sheet open={Boolean(unitId)} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
          <SheetHeader className="border-b p-6">
            <SheetTitle className="font-serif text-[28px] leading-9 font-normal">
              {unit ? `Box ${unit.reference}` : 'Box'}
            </SheetTitle>
            <SheetDescription asChild>
              <div>
                {unit ? (
                  <StatusBadge tone={UNIT_STATUS[unit.status].tone}>
                    {UNIT_STATUS[unit.status].label}
                  </StatusBadge>
                ) : null}
              </div>
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-6">
            {query.isError ? (
              <ErrorState error={query.error} onRetry={() => void query.refetch()} />
            ) : !unit ? (
              <LoadingBlock lines={4} />
            ) : (
              <>
                <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-x-4 gap-y-3">
                  {rows.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                  {editable ? (
                    <div className="contents">
                      <dt className="text-[13px] font-medium text-muted-foreground">
                        Code d’accès
                      </dt>
                      <dd>
                        <AccessCode key={unit.id} companyId={company.id} unit={unit} />
                      </dd>
                    </div>
                  ) : null}
                </dl>
                <section className="flex flex-col gap-3">
                  <h2 className="text-[13px] font-medium tracking-wide text-muted-foreground uppercase">
                    Bail
                  </h2>
                  {unit.currentLease ? (
                    <div className="rounded-md border p-4">
                      <p className="font-medium">
                        {unit.currentLease.tenant.firstName} {unit.currentLease.tenant.lastName}
                      </p>
                      <p className="text-[13px] text-muted-foreground">
                        {LEASE_STATUS[unit.currentLease.status]} depuis le{' '}
                        {formatDate(unit.currentLease.startDate)} ·{' '}
                        <span className="tabular">
                          {formatCents(unit.currentLease.monthlyRentCents)}
                        </span>{' '}
                        par mois
                      </p>
                      <p className="text-[13px] text-muted-foreground">
                        Référence de virement :{' '}
                        <span className="tabular">{unit.currentLease.paymentReference}</span>
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Aucun bail en cours.</p>
                  )}
                  {unit.pastLeases.length > 0 ? (
                    <p className="text-[13px] text-muted-foreground">
                      {unit.pastLeases.length} bail{unit.pastLeases.length > 1 ? 'x' : ''} terminé
                      {unit.pastLeases.length > 1 ? 's' : ''}.
                    </p>
                  ) : null}
                </section>
              </>
            )}
          </div>
          {unit ? (
            <div className="flex flex-col-reverse gap-2 border-t p-6 sm:flex-row sm:justify-between">
              {editable ? (
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 aria-hidden strokeWidth={1.5} />
                  Supprimer le box
                </Button>
              ) : (
                <span />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                {editable ? (
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    <Pencil aria-hidden strokeWidth={1.5} />
                    Modifier
                  </Button>
                ) : null}
                <Button asChild>
                  <Link href={`/gestion/${company.id}/box/${unit.id}`}>Ouvrir la fiche</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
      {unit ? (
        <>
          <UnitFormSheet
            companyId={company.id}
            siteId={unit.siteId}
            unit={unit}
            open={editing}
            onOpenChange={setEditing}
          />
          <ConfirmDialog
            open={deleting}
            onOpenChange={setDeleting}
            title={`Supprimer le box ${unit.reference} ?`}
            description="Le box sera retiré du site. Ses documents restent dans ceux de la société. Un box qui a déjà eu un bail ne peut pas être supprimé."
            confirmLabel="Supprimer le box"
            onConfirm={async () => {
              await api(`/companies/${company.id}/units/${unit.id}`, { method: 'DELETE' });
              onOpenChange(false);
              queryClient.removeQueries({ queryKey: ['companies', company.id, 'units', unit.id] });
              await queryClient.invalidateQueries({ queryKey: ['companies', company.id, 'sites'] });
              toast.success(`Box ${unit.reference} supprimé.`);
            }}
          />
        </>
      ) : null}
    </>
  );
}
