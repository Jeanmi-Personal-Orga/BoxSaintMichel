'use client';

import type { CandidateApplication } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DOCUMENT_TYPE_LABELS } from '@loumybox/shared';
import { AlertCircle, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import {
  calendarDay,
  candidateActions,
  canSendDocuments,
  missingRequired,
  PAYMENT_BY,
  type StepState,
  trackSteps,
} from '@/lib/candidate';
import { formatCents, formatDate } from '@/lib/format';
import { APPLICATION_STATUS } from '@/lib/labels';
import { areaLabel } from '@/lib/public-site';
import { keys } from '@/lib/queries';
import { cn } from 'cn';

const DOT: Record<StepState, string> = {
  done: 'bg-status-libre',
  current: 'bg-status-attente',
  todo: 'bg-border',
};

/** Badge de la demande : « En attente de réponse », « Acceptée », « Bail signé »… */
function statusOf(a: CandidateApplication) {
  if (a.lease?.status === 'ACTIVE') return { tone: 'libre' as const, label: 'Bail en cours' };
  if (a.lease?.signedAt) return { tone: 'libre' as const, label: 'Bail signé' };
  if (a.status === 'PENDING') return { tone: 'attente' as const, label: 'En attente de réponse' };
  return APPLICATION_STATUS[a.status];
}

/** Suivi d'une demande, de l'envoi au code d'accès (maquettes « Web / E / 07 et 08 »). */
export function TrackCard({ application: a }: { application: CandidateApplication }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const actions = candidateActions(a);
  const cancel = useMutation({
    mutationFn: () => api(`/me/applications/${a.id}/cancel`, { method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.candidate });
      toast.success(`Demande annulée : le box ${a.unit.reference} est de nouveau libre.`);
    },
  });
  const status = statusOf(a);
  const area = areaLabel(a.unit.areaM2);
  const subtitle = [
    a.desiredStartDate ? `Entrée souhaitée le ${calendarDay(a.desiredStartDate)}` : null,
    PAYMENT_BY[a.paymentPreference],
  ]
    .filter(Boolean)
    .join(' · ')
    .replace(/^./, (c) => c.toUpperCase());
  const owner = a.company.contact?.name ?? a.company.name;
  const missing = a.status === 'PENDING' ? missingRequired(a) : [];

  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] leading-5 text-muted-foreground">
          {a.mode === 'DIRECT' || a.lease?.status === 'ACTIVE'
            ? 'Location'
            : 'Demande de réservation'}
        </span>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-[24px] leading-8">
          Box {a.unit.reference}
          {area ? ` · ${area}` : ''} · {formatCents(a.unit.monthlyRentCents)} par mois
        </h2>
        <p className="text-[13px] leading-5 text-muted-foreground">{subtitle}</p>
      </div>

      {a.lease?.accessCode ? (
        <div className="flex items-center gap-3 rounded-xl bg-sand-soft p-4">
          <KeyRound className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="text-[13px] leading-5">
            Code d’accès au box :{' '}
            <span className="tabular text-[18px] font-semibold tracking-wider">
              {a.lease.accessCode}
            </span>
          </p>
        </div>
      ) : null}

      {missing.length > 0 && canSendDocuments(a) ? (
        <div className="flex flex-col gap-3 rounded-xl bg-sand-soft p-4 sm:flex-row sm:items-center">
          <AlertCircle className="size-5 shrink-0 text-status-impaye" aria-hidden />
          <p className="flex-1 text-[13px] leading-5">
            {missing.some((m) => m.request)
              ? `${owner} vous redemande : ${missing
                  .filter((m) => m.request)
                  .map((m) => DOCUMENT_TYPE_LABELS[m.type].toLowerCase())
                  .join(
                    ', ',
                  )}. Sans réponse avant le ${formatDate(missing.find((m) => m.request)!.request!.dueAt)}, la demande est annulée.`
              : `Il manque : ${missing.map((m) => DOCUMENT_TYPE_LABELS[m.type].toLowerCase()).join(', ')}. ${owner} ne peut pas accepter votre demande sans ces pièces.`}
          </p>
          <Button size="sm" asChild>
            <Link href={`/espace/demandes/${a.id}/pieces`}>Envoyer mes pièces</Link>
          </Button>
        </div>
      ) : null}

      <ol className="flex flex-col" aria-label="Étapes de la demande">
        {trackSteps(a).map((s) => (
          <li key={s.title} className="flex items-start gap-3 border-b py-3 last:border-b-0">
            <span
              className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', DOT[s.state])}
              aria-hidden
            />
            <span className="flex flex-col">
              <span
                className={cn(
                  'text-[13px] leading-5 font-semibold',
                  s.state === 'todo' && 'text-muted-foreground',
                )}
              >
                {s.title}
                <span className="sr-only">
                  {{ done: ' : fait', current: ' : en cours', todo: ' : à venir' }[s.state]}
                </span>
              </span>
              {s.detail ? (
                <span className="text-[12px] leading-4 text-muted-foreground">{s.detail}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>

      {actions.sign || actions.cancel || a.status === 'PENDING' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] leading-4 text-muted-foreground">
            {a.status === 'PENDING' ? `Vous recevez un email dès que ${owner} aura répondu.` : ''}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {actions.cancel ? (
              <Button variant="ghost" className="text-primary" onClick={() => setConfirming(true)}>
                Annuler ma demande
              </Button>
            ) : null}
            {actions.sign && a.lease ? (
              <Button asChild>
                <Link href={`/espace/bail/${a.lease.id}`}>Lire et signer le bail</Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Annuler votre demande ?"
        description={`Le box ${a.unit.reference} redevient libre pour d’autres personnes${a.lease ? ' et le bail préparé est supprimé' : ''}. Vous pourrez faire une nouvelle demande s’il est encore libre.`}
        confirmLabel="Annuler ma demande"
        pendingLabel="Annulation…"
        onConfirm={async () => {
          await cancel.mutateAsync();
        }}
      />
    </section>
  );
}
