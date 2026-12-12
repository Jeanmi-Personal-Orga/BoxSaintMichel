'use client';

import type { Lease, UnitDetail } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, FilePlus2, Pencil, Square } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Details } from '@/components/app/section';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatCents, formatDate } from '@/lib/format';
import { LEASE_STATUS, fullName } from '@/lib/labels';
import { canEdit, useCompany } from '@/lib/session';
import { EndLeaseDialog } from './end-lease-dialog';
import { LeaseFormSheet } from './lease-form';
import { LeasePdfLink } from './lease-pdf-link';

/** Bail en cours ou en préparation d'un box, avec ses actions ; ou l'invitation à en créer un. */
export function LeaseCard({ unit, lease }: { unit: UnitDetail; lease: Lease | null | undefined }) {
  const { company } = useCompany();
  const editable = canEdit(company);
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<'create' | 'edit' | 'activate' | 'end' | null>(null);
  const base = `/gestion/${company.id}`;

  if (!lease) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-card border border-dashed p-6">
        <p className="text-muted-foreground">
          {unit.status === 'PENDING'
            ? 'Une demande de réservation attend une réponse sur ce box. Acceptez-la pour créer le bail.'
            : 'Aucun bail en cours sur ce box.'}
        </p>
        {unit.status === 'PENDING' ? (
          <Button variant="outline" asChild>
            <Link href={`${base}/demandes`}>Voir les demandes</Link>
          </Button>
        ) : editable ? (
          <Button onClick={() => setPanel('create')}>
            <FilePlus2 aria-hidden strokeWidth={1.5} />
            Créer un bail
          </Button>
        ) : null}
        {editable ? (
          <LeaseFormSheet
            companyId={company.id}
            unit={unit}
            open={panel === 'create'}
            onOpenChange={(o) => setPanel(o ? 'create' : null)}
          />
        ) : null}
      </div>
    );
  }

  const status = LEASE_STATUS[lease.status];
  const endingSoon = lease.status === 'ACTIVE' && lease.endDate;
  return (
    <div className="flex flex-col gap-4 rounded-card border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${base}/locataires/${lease.tenant.id}`}
          className="font-serif text-[22px] leading-7 hover:underline"
        >
          {fullName(lease.tenant)}
        </Link>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      {lease.status === 'DRAFT' ? (
        <p className="text-[13px] text-muted-foreground">
          Rien n’est dû tant que le bail n’est pas activé. Activez-le une fois signé.
        </p>
      ) : null}
      {endingSoon ? (
        <p className="rounded-md border border-status-attente/50 bg-status-attente/10 px-4 py-3">
          Le bail se termine le {formatDate(lease.endDate!)} ; le box redeviendra libre ce jour-là.
        </p>
      ) : null}
      <Details
        rows={[
          [lease.status === 'DRAFT' ? 'Début prévu' : 'Début', formatDate(lease.startDate)],
          ['Fin', lease.endDate ? formatDate(lease.endDate) : 'Sans date de fin'],
          [
            'Loyer mensuel',
            <span key="r" className="tabular">
              {formatCents(lease.monthlyRentCents)}
            </span>,
          ],
          [
            'Dépôt de garantie',
            <span key="d" className="tabular">
              {lease.depositCents ? formatCents(lease.depositCents) : 'Aucun'}
            </span>,
          ],
          ['Paiement', `le ${lease.paymentDay === 1 ? '1er' : lease.paymentDay} du mois`],
          [
            'Référence de virement',
            <span key="p" className="tabular">
              {lease.paymentReference}
            </span>,
          ],
          ...(lease.signedAt ? [['Signé le', formatDate(lease.signedAt)] as [string, string]] : []),
        ]}
      />
      <LeasePdfLink path={`/companies/${company.id}/leases/${lease.id}/pdf`} />
      {editable && lease.status === 'DRAFT' ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setPanel('edit')}>
            <Pencil aria-hidden strokeWidth={1.5} />
            Modifier le bail
          </Button>
          <Button onClick={() => setPanel('activate')}>
            <CircleCheck aria-hidden strokeWidth={1.5} />
            Activer le bail
          </Button>
        </div>
      ) : null}
      {editable && lease.status === 'ACTIVE' ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setPanel('end')}>
            <Square aria-hidden strokeWidth={1.5} />
            {endingSoon ? 'Changer la date de fin' : 'Terminer le bail'}
          </Button>
        </div>
      ) : null}

      {editable ? (
        <>
          <LeaseFormSheet
            companyId={company.id}
            unit={unit}
            lease={lease}
            open={panel === 'edit'}
            onOpenChange={(o) => setPanel(o ? 'edit' : null)}
          />
          <ConfirmDialog
            open={panel === 'activate'}
            onOpenChange={(o) => setPanel(o ? 'activate' : null)}
            title={`Activer le bail de ${fullName(lease.tenant)} ?`}
            description={`Le box ${unit.reference} passe en occupé. ${
              lease.depositCents
                ? `Le dépôt de garantie (${formatCents(lease.depositCents)}) et le premier loyer (${formatCents(lease.monthlyRentCents)}) sont dus`
                : `Le premier loyer (${formatCents(lease.monthlyRentCents)}) est dû`
            } le ${formatDate(lease.startDate)}. Pendant la bêta, le bail est signé sur papier : activez-le une fois signé.`}
            confirmLabel="Activer le bail"
            pendingLabel="Activation…"
            destructive={false}
            onConfirm={async () => {
              await api(`/companies/${company.id}/leases/${lease.id}/activate`, {
                method: 'POST',
              });
              await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
              toast.success(
                `Bail de ${fullName(lease.tenant)} activé. Le box ${unit.reference} est occupé.`,
              );
            }}
          />
          <EndLeaseDialog
            companyId={company.id}
            lease={lease}
            open={panel === 'end'}
            onOpenChange={(o) => setPanel(o ? 'end' : null)}
          />
        </>
      ) : null}
    </div>
  );
}
