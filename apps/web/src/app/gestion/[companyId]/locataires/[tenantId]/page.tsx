'use client';

import { ArrowLeft, Mail, Pencil, Phone } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { Details, Section } from '@/components/app/section';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { TenantFormSheet } from '@/components/tenants/tenant-form';
import { Button } from '@/components/ui/button';
import { formatCents, formatDate, formatMonth, formatShortDate } from '@/lib/format';
import {
  APPLICATION_STATUS,
  LEASE_STATUS,
  PAYMENT_METHODS,
  PAYMENT_PREFERENCES,
  PAYMENT_STATUS,
  fullName,
} from '@/lib/labels';
import { useTenant } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

/** Échéances affichées sur la fiche ; le suivi complet est dans « Paiements » (W5). */
const RECENT_PAYMENTS = 6;

export default function TenantPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { company } = useCompany();
  const query = useTenant(company.id, tenantId);
  const editable = canEdit(company);
  const [editing, setEditing] = useState(false);
  const base = `/gestion/${company.id}`;

  const back = (
    <Link
      href={`${base}/locataires`}
      className="inline-flex items-center gap-1.5 text-[13px] text-primary hover:underline"
    >
      <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
      Tous les locataires
    </Link>
  );
  if (query.isError) {
    return (
      <>
        {back}
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  }
  if (!query.data) return <LoadingBlock />;
  const t = query.data;
  const unitOf = new Map(t.leases.map((l) => [l.id, l.unit.reference]));
  const payments = t.payments.slice(0, RECENT_PAYMENTS);

  return (
    <>
      <div className="flex flex-col gap-4">
        {back}
        <PageHeader
          title={fullName(t)}
          description={
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <a
                href={`mailto:${t.email}`}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <Mail className="size-4" strokeWidth={1.5} aria-hidden />
                {t.email}
              </a>
              {t.phone ? (
                <a
                  href={`tel:${t.phone.replace(/[^+\d]/g, '')}`}
                  className="tabular inline-flex items-center gap-1.5 hover:underline"
                >
                  <Phone className="size-4" strokeWidth={1.5} aria-hidden />
                  {t.phone}
                </a>
              ) : null}
            </span>
          }
          action={
            editable ? (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden strokeWidth={1.5} />
                Modifier la fiche
              </Button>
            ) : null
          }
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-8">
          <Section title="Coordonnées">
            <Details
              rows={[
                [
                  'Adresse',
                  t.address ?? <span className="text-muted-foreground">Non renseignée</span>,
                ],
                ['Paiement habituel', PAYMENT_PREFERENCES[t.paymentPreference]],
                ['Type', t.isProfessional ? 'Professionnel' : 'Particulier'],
                [
                  'Espace locataire',
                  t.hasAccount ? (
                    'Compte ouvert'
                  ) : (
                    <span className="text-muted-foreground">Pas encore de compte</span>
                  ),
                ],
                ['Fiche créée le', formatDate(t.createdAt)],
              ]}
            />
          </Section>

          <Section title="Demandes">
            {t.applications.length === 0 ? (
              <p className="text-muted-foreground">Aucune demande de réservation.</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-lg border bg-card">
                {t.applications.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`${base}/demandes?demande=${a.id}`}
                      className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/40"
                    >
                      <span>
                        Box {a.unit.reference}
                        <span className="block text-[13px] text-muted-foreground">
                          Envoyée le {formatDate(a.createdAt)}
                        </span>
                      </span>
                      <StatusBadge tone={APPLICATION_STATUS[a.status].tone}>
                        {APPLICATION_STATUS[a.status].label}
                      </StatusBadge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-8">
          <Section title="Baux">
            {t.leases.length === 0 ? (
              <p className="text-muted-foreground">
                Aucun bail. Un bail est créé quand vous acceptez une demande de ce locataire.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {t.leases.map((l) => (
                  <li key={l.id} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
                    <div className="flex items-start justify-between gap-4">
                      <Link
                        href={`${base}/sites/${l.unit.site.id}`}
                        className="font-medium hover:underline"
                      >
                        Box {l.unit.reference} · {l.unit.site.name}
                      </Link>
                      <StatusBadge tone={LEASE_STATUS[l.status].tone}>
                        {LEASE_STATUS[l.status].label}
                      </StatusBadge>
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      {l.endDate
                        ? `Du ${formatDate(l.startDate)} au ${formatDate(l.endDate)}`
                        : `Depuis le ${formatDate(l.startDate)}`}{' '}
                      · <span className="tabular">{formatCents(l.monthlyRentCents)}</span> par mois
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      Référence de virement : <span className="tabular">{l.paymentReference}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section
            title="Dernières échéances"
            action={
              t.payments.length > RECENT_PAYMENTS ? (
                <span className="text-[13px] text-muted-foreground">
                  {RECENT_PAYMENTS} sur {t.payments.length}
                </span>
              ) : null
            }
          >
            {payments.length === 0 ? (
              <p className="text-muted-foreground">Aucune échéance pour l’instant.</p>
            ) : (
              <ul className="flex flex-col divide-y rounded-lg border bg-card">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <span className="min-w-0">
                      <span className="first-letter:uppercase">
                        {p.kind === 'DEPOSIT'
                          ? 'Dépôt de garantie'
                          : `Loyer de ${formatMonth(p.period ?? p.dueDate)}`}
                      </span>
                      <span className="block text-[13px] text-muted-foreground">
                        Box {unitOf.get(p.leaseId) ?? '—'} ·{' '}
                        {p.paidAt
                          ? `reçu le ${formatShortDate(p.paidAt)}${p.method ? ` · ${PAYMENT_METHODS[p.method].toLowerCase()}` : ''}`
                          : `dû le ${formatShortDate(p.dueDate)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="tabular font-medium">{formatCents(p.amountDueCents)}</span>
                      <StatusBadge tone={PAYMENT_STATUS[p.status].tone}>
                        {PAYMENT_STATUS[p.status].label}
                      </StatusBadge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <TenantFormSheet companyId={company.id} tenant={t} open={editing} onOpenChange={setEditing} />
    </>
  );
}
