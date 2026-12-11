'use client';

import type { Visit } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { CancelVisitDialog } from '@/components/visits/visit-actions';
import { api, ApiError } from '@/lib/api';
import { keys, useMyVisits } from '@/lib/queries';
import { isOpenVisit, slotDay, slotRange, slotTime, VISIT_STATUS } from '@/lib/visits';

/** « Vos visites » de l'espace : à venir, avec accepter le créneau proposé ou annuler. */
export function VisitsCard() {
  const visits = useMyVisits();
  const upcoming = (visits.data ?? []).filter((v) => isOpenVisit(v.status));
  if (upcoming.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-card border bg-card p-5">
      <h2 className="text-[18px] leading-6 font-semibold">Vos visites</h2>
      <ul className="flex flex-col divide-y">
        {upcoming.map((v) => (
          <VisitRow key={v.id} visit={v} />
        ))}
      </ul>
    </section>
  );
}

function VisitRow({ visit: v }: { visit: Visit }) {
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const [pending, setPending] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.myVisits });

  async function accept() {
    setPending(true);
    try {
      await api(`/me/visits/${v.id}/accept-slot`, { method: 'POST' });
      await refresh();
      toast.success('Créneau accepté : votre visite est confirmée.');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Le créneau n’a pas pu être accepté.');
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/sites/${v.site.publicSlug}`}
          className="font-medium hover:underline focus-visible:underline"
        >
          {v.site.name}
        </Link>
        <StatusBadge tone={VISIT_STATUS[v.status].tone}>{VISIT_STATUS[v.status].label}</StatusBadge>
      </div>
      <p className="text-[13px] leading-5">
        {slotDay(v.startsAt)} · {slotRange(v.startsAt, v.endsAt)}
        <br />
        <span className="text-muted-foreground">{v.site.address}</span>
      </p>
      {v.status === 'RESCHEDULED' && v.proposedStartsAt ? (
        <div className="flex flex-col gap-2 rounded-md border border-status-attente/50 bg-status-attente/10 p-3 text-[13px] leading-5">
          <p>
            {v.companyName} vous propose le {slotDay(v.proposedStartsAt).toLowerCase()} à{' '}
            {slotTime(v.proposedStartsAt)}.
          </p>
          <Button size="sm" disabled={pending} onClick={() => void accept()}>
            {pending ? 'Envoi…' : 'Accepter ce créneau'}
          </Button>
        </div>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        className="self-start px-0 text-destructive hover:bg-transparent hover:underline"
        onClick={() => setCancelling(true)}
      >
        Annuler la visite
      </Button>
      <CancelVisitDialog
        open={cancelling}
        onOpenChange={setCancelling}
        who="Le propriétaire"
        onCancel={async (message) => {
          await api(`/me/visits/${v.id}/cancel`, { method: 'POST', body: { message } });
          await refresh();
          toast.success('Visite annulée.');
        }}
      />
    </li>
  );
}
