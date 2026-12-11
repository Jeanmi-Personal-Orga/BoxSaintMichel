'use client';

import type { Visit } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Details, Section } from '@/components/app/section';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatCents } from '@/lib/format';
import { fullName } from '@/lib/labels';
import { keys, useVisits } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';
import { isOpenVisit, slotDay, slotRange, slotShort, slotTime, VISIT_STATUS } from '@/lib/visits';
import { CancelVisitDialog, ProposeSlotDialog } from './visit-actions';

const area = (v: Visit) =>
  v.unit
    ? `${v.unit.reference}${v.unit.areaM2 ? ` · ${String(v.unit.areaM2).replace('.', ',')} m²` : ''}`
    : '—';

/**
 * Onglet « Visites » des demandes (maquettes « Web / G / 01 et 02 ») : à venir d'abord, les
 * visites passées ou annulées restent 30 jours.
 */
export function VisitsPanel({
  openId,
  onOpen,
}: {
  openId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const { company } = useCompany();
  const visits = useVisits(company.id);
  if (visits.isError) {
    return <ErrorState error={visits.error} onRetry={() => void visits.refetch()} />;
  }
  if (!visits.data) return <LoadingBlock />;
  const rows = [...visits.data].sort(
    (a, b) =>
      Number(!isOpenVisit(a.status)) - Number(!isOpenVisit(b.status)) ||
      (isOpenVisit(a.status) ? 1 : -1) * (Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  );
  const selected = rows.find((v) => v.id === openId) ?? null;
  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          title="Aucune visite"
          description="Activez les visites dans les réglages d’un site : le bouton « Demander une visite » apparaît sur sa page publique."
        />
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-2 lg:hidden">
            {rows.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => onOpen(v.id)}
                  className="flex w-full items-center gap-4 rounded-card border bg-card p-4 text-left hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-medium">{fullName(v.visitor)}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {slotShort(v.startsAt)} · {v.site.name}
                    </span>
                  </span>
                  <StatusBadge tone={VISIT_STATUS[v.status].tone}>
                    {VISIT_STATUS[v.status].label}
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
                  {['Visiteur', 'Créneau', 'Site', 'Box', 'Statut'].map((h, i) => (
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
                {rows.map((v) => (
                  <TableRow
                    key={v.id}
                    className="cursor-pointer"
                    data-state={v.id === openId ? 'selected' : undefined}
                    onClick={() => onOpen(v.id)}
                  >
                    <TableCell className="pl-6">
                      <button
                        type="button"
                        className="font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpen(v.id);
                        }}
                      >
                        {fullName(v.visitor)}
                      </button>
                    </TableCell>
                    <TableCell className="tabular">{slotShort(v.startsAt)}</TableCell>
                    <TableCell>{v.site.name}</TableCell>
                    <TableCell>{area(v)}</TableCell>
                    <TableCell>
                      <StatusBadge tone={VISIT_STATUS[v.status].tone}>
                        {VISIT_STATUS[v.status].label}
                      </StatusBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-[13px] text-muted-foreground">
            Les visites passées restent 30 jours dans la liste.
          </p>
        </div>
      )}
      <VisitSheet visit={selected} onOpenChange={(o) => !o && onOpen(null)} />
    </>
  );
}

function VisitSheet({
  visit: v,
  onOpenChange,
}: {
  visit: Visit | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const [proposing, setProposing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [pending, setPending] = useState(false);
  const editable = canEdit(company);
  const base = v ? `/companies/${company.id}/visits/${v.id}` : '';
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.visits(company.id) });

  async function confirm() {
    setPending(true);
    try {
      await api(`${base}/confirm`, { method: 'POST' });
      await refresh();
      toast.success('Visite confirmée. Le visiteur reçoit l’adresse et vos consignes par email.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'La visite n’a pas pu être confirmée.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Sheet open={Boolean(v)} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
          <SheetHeader className="border-b p-6">
            <SheetTitle className="font-serif text-[28px] leading-9 font-normal">
              {v ? fullName(v.visitor) : 'Visite'}
            </SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-wrap items-center gap-2">
                {v ? (
                  <>
                    <StatusBadge tone={VISIT_STATUS[v.status].tone}>
                      {VISIT_STATUS[v.status].label}
                    </StatusBadge>
                    <span>{v.visitor.email}</span>
                  </>
                ) : null}
              </div>
            </SheetDescription>
          </SheetHeader>
          {v ? (
            <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-6">
              {v.status === 'RESCHEDULED' && v.proposedStartsAt ? (
                <p className="rounded-md border border-status-attente/50 bg-status-attente/10 px-4 py-3">
                  Vous avez proposé le {slotDay(v.proposedStartsAt).toLowerCase()} à{' '}
                  {slotTime(v.proposedStartsAt)}. En attente de la réponse du visiteur.
                </p>
              ) : null}
              <Section title="Créneau">
                <Details
                  rows={[
                    ['Date', slotDay(v.startsAt)],
                    ['Heure', slotRange(v.startsAt, v.endsAt)],
                    ['Site', v.site.name],
                    [
                      'Box qui l’intéresse',
                      v.unit
                        ? `${area(v)} · ${formatCents(v.unit.monthlyRentCents)}`
                        : 'Pas encore choisi',
                    ],
                    ['Rappel', 'La veille à 18 h, par email'],
                  ]}
                />
              </Section>
              {v.message ? (
                <Section title="Message du visiteur">
                  <p className="whitespace-pre-line">{v.message}</p>
                </Section>
              ) : null}
              {editable && isOpenVisit(v.status) ? (
                <div className="flex flex-col gap-2">
                  {v.status === 'TO_CONFIRM' ? (
                    <Button disabled={pending} onClick={() => void confirm()}>
                      {pending ? 'Confirmation…' : 'Confirmer la visite'}
                    </Button>
                  ) : null}
                  <Button variant="outline" onClick={() => setProposing(true)}>
                    Proposer un autre créneau
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setCancelling(true)}
                  >
                    Annuler la visite
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
      <ProposeSlotDialog
        open={proposing}
        onOpenChange={setProposing}
        onPropose={async (startsAt, message) => {
          await api(`${base}/propose-slot`, { method: 'POST', body: { startsAt, message } });
          await refresh();
          toast.success('Créneau proposé. Le visiteur est prévenu par email.');
        }}
      />
      <CancelVisitDialog
        open={cancelling}
        onOpenChange={setCancelling}
        who="Le visiteur"
        onCancel={async (message) => {
          await api(`${base}/cancel`, { method: 'POST', body: { message } });
          await refresh();
          toast.success('Visite annulée. Le visiteur est prévenu par email.');
        }}
      />
    </>
  );
}
