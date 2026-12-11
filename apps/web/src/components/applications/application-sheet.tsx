'use client';

import { type Application, DOCUMENT_TYPE_LABELS } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { CandidateDocuments } from '@/components/applications/candidate-documents';
import { acceptBlockers } from '@/lib/application-decision';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Details, Section } from '@/components/app/section';
import { StatusBadge } from '@/components/app/status-badge';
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
import { APPLICATION_STATUS, fullName } from '@/lib/labels';
import { useApplication } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

/**
 * Détail d'une demande. Propriétaire et gestionnaire voient les pièces et décident ; l'associé
 * voit la demande sans les pièces (l'API les lui refuse).
 */
export function ApplicationSheet({
  application,
  onOpenChange,
}: {
  application: Application | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { company } = useCompany();
  const editable = canEdit(company);
  const queryClient = useQueryClient();
  const detail = useApplication(company.id, application?.id ?? null, editable);
  const [deciding, setDeciding] = useState<'accept' | 'reject' | null>(null);
  const a = application;
  // Tant que les pièces ne sont pas chargées, on ne sait pas si la demande peut être acceptée.
  const blockers = detail.data ? acceptBlockers(detail.data) : null;
  const missingNames = (blockers?.missing ?? [])
    .map((t) => DOCUMENT_TYPE_LABELS[t].toLowerCase())
    .join(', ');

  async function decide(action: 'accept' | 'reject') {
    if (!a) return;
    await api(`/companies/${company.id}/applications/${a.id}/${action}`, { method: 'POST' });
    // Demande, box (statut) et locataire (bail créé) changent : tout ce qui touche la société.
    await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
    toast.success(
      action === 'accept'
        ? `Demande de ${fullName(a.tenant)} acceptée. Le bail du box ${a.unit.reference} est en préparation.`
        : `Demande de ${fullName(a.tenant)} refusée.`,
    );
  }

  return (
    <>
      <Sheet open={Boolean(a)} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
          <SheetHeader className="border-b p-6">
            <SheetTitle className="font-serif text-[28px] leading-9 font-normal">
              {a ? fullName(a.tenant) : 'Demande'}
            </SheetTitle>
            <SheetDescription asChild>
              <div className="flex flex-wrap items-center gap-2">
                {a ? (
                  <>
                    <StatusBadge tone={APPLICATION_STATUS[a.status].tone}>
                      {APPLICATION_STATUS[a.status].label}
                    </StatusBadge>
                    <span>
                      Box {a.unit.reference} · {a.unit.site.name}
                    </span>
                  </>
                ) : null}
              </div>
            </SheetDescription>
          </SheetHeader>
          {a ? (
            <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-6">
              {a.status === 'PENDING' && a.expiresAt ? (
                <p className="rounded-md border border-status-attente/50 bg-status-attente/10 px-4 py-3">
                  Sans réponse, cette demande expire le {formatDate(a.expiresAt)} et le box
                  redevient libre.
                </p>
              ) : null}
              <Section title="Box demandé">
                <Details
                  rows={[
                    ['Box', `${a.unit.reference} · ${a.unit.site.name}`],
                    [
                      'Loyer mensuel',
                      <span key="r" className="tabular">
                        {formatCents(a.unit.monthlyRentCents)}
                      </span>,
                    ],
                    [
                      'Dépôt de garantie',
                      <span key="d" className="tabular">
                        {a.unit.depositCents ? formatCents(a.unit.depositCents) : 'Aucun'}
                      </span>,
                    ],
                    ['Envoyée le', formatDate(a.createdAt)],
                    ...(a.decidedAt
                      ? [['Décidée le', formatDate(a.decidedAt)] as [string, string]]
                      : []),
                  ]}
                />
              </Section>
              <Section
                title="Candidat"
                action={
                  <Link
                    href={`/gestion/${company.id}/locataires/${a.tenant.id}`}
                    className="text-[13px] text-primary hover:underline"
                  >
                    Voir la fiche
                  </Link>
                }
              >
                <Details
                  rows={[
                    [
                      'Email',
                      <a key="e" href={`mailto:${a.tenant.email}`} className="hover:underline">
                        {a.tenant.email}
                      </a>,
                    ],
                    [
                      'Téléphone',
                      a.tenant.phone ? (
                        <span key="p" className="tabular">
                          {a.tenant.phone}
                        </span>
                      ) : (
                        '—'
                      ),
                    ],
                    ['Type', a.tenant.isProfessional ? 'Professionnel' : 'Particulier'],
                    [
                      'Entrée souhaitée',
                      a.desiredStartDate ? formatDate(`${a.desiredStartDate}T12:00:00Z`) : '—',
                    ],
                    ['Usage du box', a.usage ?? '—'],
                  ]}
                />
                {a.message ? (
                  <blockquote className="rounded-lg border-l-4 border-primary/40 bg-card px-4 py-3 whitespace-pre-line">
                    {a.message}
                  </blockquote>
                ) : null}
              </Section>
              <Section title="Pièces du candidat">
                {editable ? (
                  <CandidateDocuments applicationId={a.id} open={a.status === 'PENDING'} />
                ) : (
                  <p className="text-muted-foreground">
                    Les pièces ne sont visibles que par le propriétaire et le gestionnaire.
                  </p>
                )}
              </Section>
            </div>
          ) : null}
          {a && editable && a.status === 'PENDING' ? (
            <div className="flex flex-col gap-3 border-t p-6">
              {blockers?.missing.length ? (
                <p className="text-[13px] text-muted-foreground">
                  Il manque : {missingNames}. Le candidat l’envoie depuis son espace ; vous pourrez
                  accepter une fois la pièce reçue et validée.
                </p>
              ) : null}
              {blockers?.toReview ? (
                <p className="text-[13px] text-muted-foreground">
                  {blockers.toReview} pièce{blockers.toReview > 1 ? 's' : ''} à vérifier avant de
                  pouvoir accepter la demande.
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setDeciding('reject')}>
                  <X aria-hidden strokeWidth={1.5} />
                  Refuser la demande
                </Button>
                <Button
                  onClick={() => setDeciding('accept')}
                  disabled={!blockers || blockers.missing.length > 0 || blockers.toReview > 0}
                >
                  <Check aria-hidden strokeWidth={1.5} />
                  Accepter la demande
                </Button>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
      {a ? (
        <>
          <ConfirmDialog
            open={deciding === 'accept'}
            onOpenChange={(o) => setDeciding(o ? 'accept' : null)}
            title={`Accepter la demande de ${fullName(a.tenant)} ?`}
            description={`Un bail en préparation est créé pour le box ${a.unit.reference}, au loyer de ${formatCents(a.unit.monthlyRentCents)} par mois. Un email est envoyé à ${a.tenant.firstName}.`}
            confirmLabel="Accepter la demande"
            pendingLabel="Acceptation…"
            destructive={false}
            onConfirm={() => decide('accept')}
          />
          <ConfirmDialog
            open={deciding === 'reject'}
            onOpenChange={(o) => setDeciding(o ? 'reject' : null)}
            title={`Refuser la demande de ${fullName(a.tenant)} ?`}
            description={`Le box ${a.unit.reference} redevient libre. Un email est envoyé à ${a.tenant.firstName}, sans motif, avec un lien vers les autres box libres du site. Ses pièces seront supprimées dans 30 jours.`}
            confirmLabel="Refuser la demande"
            pendingLabel="Refus…"
            onConfirm={() => decide('reject')}
          />
        </>
      ) : null}
    </>
  );
}
