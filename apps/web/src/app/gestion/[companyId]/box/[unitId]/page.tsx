'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Mail, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { Details, Section } from '@/components/app/section';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge, UNIT_STATUS } from '@/components/app/status-badge';
import { DocumentsSection } from '@/components/documents/documents-section';
import { RecentEmails } from '@/components/emails/recent-emails';
import { LeaseCard } from '@/components/leases/lease-card';
import { PaymentList } from '@/components/leases/payment-list';
import { UnitFormSheet } from '@/components/sites/unit-form';
import { AccessCode } from '@/components/sites/unit-sheet';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatCents, formatDate } from '@/lib/format';
import { fullName } from '@/lib/labels';
import { useLease, useUnit } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

export default function UnitPage() {
  const { unitId } = useParams<{ unitId: string }>();
  const { company } = useCompany();
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useUnit(company.id, unitId);
  const unit = query.data;
  const lease = useLease(company.id, unit?.currentLease?.id ?? null);
  const editable = canEdit(company);
  const [panel, setPanel] = useState<'edit' | 'delete' | null>(null);
  const base = `/gestion/${company.id}`;

  if (query.isError) {
    return (
      <>
        <Link href={`${base}/sites`} className="text-[13px] text-primary hover:underline">
          Tous les sites
        </Link>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  }
  if (!unit) return <LoadingBlock />;
  const status = UNIT_STATUS[unit.status];
  const payments = lease.data?.payments ?? [];

  return (
    <>
      <div className="flex flex-col gap-4">
        <Link
          href={`${base}/sites/${unit.site.id}`}
          className="inline-flex items-center gap-1.5 text-[13px] text-primary hover:underline"
        >
          <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
          {unit.site.name}
        </Link>
        <PageHeader
          title={`Box ${unit.reference}`}
          description={<StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
          action={
            editable ? (
              <>
                <Button variant="outline" asChild>
                  <Link href={`/gestion/${company.id}/documents?box=${unit.id}`}>
                    <Mail aria-hidden strokeWidth={1.5} />
                    Emails
                  </Link>
                </Button>
                <Button variant="outline" onClick={() => setPanel('edit')}>
                  <Pencil aria-hidden strokeWidth={1.5} />
                  Modifier le box
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setPanel('delete')}
                  aria-label="Supprimer le box"
                >
                  <Trash2 aria-hidden strokeWidth={1.5} />
                  <span className="md:sr-only">Supprimer le box</span>
                </Button>
              </>
            ) : null
          }
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-8">
          <Section title="Le box">
            <Details
              rows={[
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
                [
                  'Surface',
                  unit.areaM2 ? `${String(unit.areaM2).replace('.', ',')} m²` : 'Non renseignée',
                ],
                ...(editable
                  ? [
                      [
                        'Code d’accès',
                        <AccessCode key="c" companyId={company.id} unit={unit} />,
                      ] as [string, React.ReactNode],
                    ]
                  : []),
              ]}
            />
          </Section>
          <DocumentsSection
            filter={{ unitId: unit.id }}
            attachTo={unit.currentLease ? { leaseId: unit.currentLease.id } : { unitId: unit.id }}
            uploadHint={
              unit.currentLease
                ? `Rattaché au box ${unit.reference} et au bail de ${fullName(unit.currentLease.tenant)}.`
                : `Rattaché au box ${unit.reference}.`
            }
            currentLeaseId={unit.currentLease?.id}
          />
          {editable ? (
            <RecentEmails
              companyId={company.id}
              filter={{ unitId: unit.id }}
              allHref={`${base}/documents?box=${unit.id}`}
              empty={`Aucun email pour le box ${unit.reference}.`}
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-8">
          <Section title="Bail">
            {unit.currentLease && !lease.data ? (
              lease.isError ? (
                <ErrorState error={lease.error} onRetry={() => void lease.refetch()} />
              ) : (
                <LoadingBlock lines={4} />
              )
            ) : (
              <LeaseCard unit={unit} lease={lease.data} />
            )}
          </Section>
          {lease.data && lease.data.status !== 'DRAFT' ? (
            <Section title="Échéances du bail">
              {payments.length === 0 ? (
                <p className="text-muted-foreground">Aucune échéance pour l’instant.</p>
              ) : (
                <PaymentList payments={[...payments].reverse()} />
              )}
            </Section>
          ) : null}
          {unit.pastLeases.length > 0 ? (
            <Section title="Baux terminés">
              <ul className="flex flex-col divide-y rounded-card border bg-card">
                {unit.pastLeases.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <span>
                      <Link href={`${base}/locataires/${l.tenant.id}`} className="hover:underline">
                        {fullName(l.tenant)}
                      </Link>
                      <span className="block text-[13px] text-muted-foreground">
                        Du {formatDate(l.startDate)} au {l.endDate ? formatDate(l.endDate) : '—'}
                      </span>
                    </span>
                    <span className="tabular shrink-0">{formatCents(l.monthlyRentCents)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>

      {editable ? (
        <>
          <UnitFormSheet
            companyId={company.id}
            siteId={unit.siteId}
            unit={unit}
            open={panel === 'edit'}
            onOpenChange={(o) => setPanel(o ? 'edit' : null)}
          />
          <ConfirmDialog
            open={panel === 'delete'}
            onOpenChange={(o) => setPanel(o ? 'delete' : null)}
            title={`Supprimer le box ${unit.reference} ?`}
            description="Le box sera retiré du site. Ses documents restent dans ceux de la société. Un box qui a déjà eu un bail ne peut pas être supprimé."
            confirmLabel="Supprimer le box"
            onConfirm={async () => {
              await api(`/companies/${company.id}/units/${unit.id}`, { method: 'DELETE' });
              queryClient.removeQueries({ queryKey: ['companies', company.id, 'units', unit.id] });
              await queryClient.invalidateQueries({ queryKey: ['companies', company.id, 'sites'] });
              toast.success(`Box ${unit.reference} supprimé.`);
              router.push(`${base}/sites/${unit.site.id}`);
            }}
          />
        </>
      ) : null}
    </>
  );
}
