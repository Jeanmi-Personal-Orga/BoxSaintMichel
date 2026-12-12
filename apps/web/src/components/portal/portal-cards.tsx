'use client';

import {
  accessShortText,
  type TenantDocument,
  type TenantLease,
  type TenantPayment,
} from '@loumybox/shared';
import { ChevronRight, Download, FileText, Lock, Mail, Phone, Plus } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/app/status-badge';
import { MessageDialog } from '@/components/portal/message-dialog';
import { Button } from '@/components/ui/button';
import { fileUrl } from '@/lib/api';
import { initials } from '@/lib/candidate';
import { formatCents, formatDate } from '@/lib/format';
import {
  documentTitle,
  howToPay,
  paymentTitle,
  remaining,
  tenantPaymentStatus,
} from '@/lib/portal';
import { cn } from 'cn';

// Cartes du portail locataire (maquettes « Mobile / C / 09 » et « Navigation / 02 à 04 »).

export function PortalCard({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex flex-col gap-4 rounded-card border bg-card p-5', className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b pb-3">
          <h2 className="text-[18px] leading-6 font-semibold">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** « Code du portail » : donné une fois le bail actif et le premier paiement reçu. */
export function AccessCodeCard({ lease }: { lease: TenantLease }) {
  return (
    <PortalCard>
      <p className="flex items-center gap-2 text-[14px] leading-5 text-muted-foreground">
        <Lock className="size-4" strokeWidth={1.5} aria-hidden />
        Code d’accès
      </p>
      {lease.accessCode ? (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="font-mono text-[28px] leading-9 font-semibold tracking-[0.2em]">
            {lease.accessCode}
          </p>
          <p className="text-[12px] leading-4 text-muted-foreground">
            {lease.unit.site.access
              ? accessShortText(lease.unit.site.access)
              : lease.unit.site.address}
          </p>
        </div>
      ) : (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {lease.status !== 'ACTIVE' || !lease.firstPaymentReceived
            ? 'Votre code vous sera envoyé par email, et apparaîtra ici, dès que le propriétaire aura reçu votre premier paiement.'
            : 'Le propriétaire n’a pas encore indiqué le code de ce box. Écrivez-lui pour l’obtenir.'}
        </p>
      )}
    </PortalCard>
  );
}

/** « Prochain loyer » : montant restant, date, état, et comment payer. */
export function NextPaymentCard({ lease }: { lease: TenantLease }) {
  const next = lease.nextPayment;
  if (!next) {
    return (
      <PortalCard>
        <p className="text-[14px] leading-5 text-muted-foreground">Prochain loyer</p>
        <p className="text-[15px] leading-6">Tous vos loyers sont à jour.</p>
      </PortalCard>
    );
  }
  const status = tenantPaymentStatus(next);
  return (
    <PortalCard>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] leading-5 text-muted-foreground">{paymentTitle(next)}</p>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-[28px] leading-9 font-semibold">{formatCents(remaining(next))}</span>
        <span className="text-[16px] text-muted-foreground">le {formatDate(next.dueDate)}</span>
      </p>
      <p className="text-[13px] leading-5 text-muted-foreground">{howToPay(lease)}</p>
    </PortalCard>
  );
}

/** Ligne d'historique : échéance, montant payé, lien vers la quittance. */
export function PaymentRow({
  payment: p,
  showUnit,
}: {
  payment: TenantPayment;
  showUnit?: boolean;
}) {
  const status = tenantPaymentStatus(p);
  return (
    <li className="flex items-center gap-3 border-b py-3 last:border-b-0">
      <FileText className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14px] leading-5 font-semibold first-letter:uppercase">
          {paymentTitle(p)}
          {showUnit ? ` · box ${p.unitReference}` : ''}
        </span>
        <span className="text-[12px] leading-4 text-muted-foreground">
          {p.paidAt
            ? `Payé le ${formatDate(p.paidAt)} · ${formatCents(p.amountPaidCents)}${p.amountPaidCents < p.amountDueCents ? ` sur ${formatCents(p.amountDueCents)}` : ''}`
            : `${formatCents(p.amountDueCents)} · échéance le ${formatDate(p.dueDate)}`}
        </span>
      </span>
      {p.hasReceipt ? (
        <a
          href={fileUrl(`/tenant/payments/${p.id}/receipt`)}
          download
          className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline"
        >
          <Download className="size-4" strokeWidth={1.5} aria-hidden />
          {p.status === 'PAID' && p.kind === 'RENT' ? 'Quittance' : 'Reçu'}
        </a>
      ) : (
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      )}
    </li>
  );
}

/** Le bail lui-même, en PDF produit à la demande : toujours en tête de « Bail et documents ». */
export function LeaseRow({ lease }: { lease: TenantLease }) {
  const detail = [
    `Box ${lease.unit.reference}`,
    lease.signedAt ? `Signé le ${formatDate(lease.signedAt)}` : 'À signer',
    'PDF',
  ].join(' · ');
  return (
    <li>
      <a
        href={fileUrl(`/tenant/leases/${lease.id}/pdf`)}
        download
        className="flex items-center gap-3 border-b py-3 last:border-b-0 hover:bg-muted/40"
      >
        <FileText className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] leading-5 font-semibold">Bail de location</span>
          <span className="truncate text-[12px] leading-4 text-muted-foreground">{detail}</span>
        </span>
        <Download className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        <span className="sr-only">Télécharger</span>
      </a>
    </li>
  );
}

/** Ligne de document : titre, détail, téléchargement. */
/** Où en est une pièce transmise : en attente, validée (jusqu'à sa date de fin), ou à renvoyer. */
function reviewText(d: TenantDocument) {
  if (d.reviewStatus === 'REJECTED') return 'Refusé, à renvoyer';
  if (d.reviewStatus === 'VALIDATED') {
    return d.validUntil ? `Validé, valable jusqu’au ${formatDate(d.validUntil)}` : 'Validé';
  }
  if (d.reviewStatus === 'PENDING') return 'Transmis, en attente de validation';
  return 'Transmis au propriétaire';
}

export function DocumentRow({ document: d }: { document: TenantDocument }) {
  const detail = [
    d.unitReference ? `Box ${d.unitReference}` : null,
    d.sentByMe ? reviewText(d) : `Ajouté le ${formatDate(d.createdAt)}`,
    d.mimeType === 'application/pdf' ? 'PDF' : 'Image',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <a
        href={fileUrl(`/tenant/documents/${d.id}/file`)}
        download
        className="flex items-center gap-3 border-b py-3 last:border-b-0 hover:bg-muted/40"
      >
        <FileText className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] leading-5 font-semibold">{documentTitle(d.type)}</span>
          <span className="truncate text-[12px] leading-4 text-muted-foreground">{detail}</span>
        </span>
        <Download className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        <span className="sr-only">Télécharger</span>
      </a>
    </li>
  );
}

/** Le propriétaire : nom, société, moyens de le joindre, message. */
export function OwnerCard({ lease }: { lease: TenantLease }) {
  const contact = lease.company.contact;
  const [first = '', last = ''] = contact ? contact.name.split(' ', 2) : [];
  return (
    <PortalCard title="Votre propriétaire">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold">
          {contact ? initials(first, last) : lease.company.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[14px] leading-5 font-semibold">
            {contact ? `${contact.name} · ${lease.company.name}` : lease.company.name}
          </span>
          {contact ? (
            <span className="flex flex-col text-[12px] leading-5 text-muted-foreground">
              <a
                href={`mailto:${contact.email}`}
                className="flex items-center gap-1.5 truncate hover:underline"
              >
                <Mail className="size-3.5" strokeWidth={1.5} aria-hidden />
                {contact.email}
              </a>
              {contact.phone ? (
                <a
                  href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-1.5 hover:underline"
                >
                  <Phone className="size-3.5" strokeWidth={1.5} aria-hidden />
                  {contact.phone}
                </a>
              ) : null}
            </span>
          ) : null}
        </span>
      </div>
      <MessageDialog
        lease={lease}
        trigger={<Button variant="outline">Écrire au propriétaire</Button>}
      />
    </PortalCard>
  );
}

/** « Mes box » : chaque bail, le box ouvert en premier, et « Louer un autre box ». */
export function MyBoxesCard({ leases, current }: { leases: TenantLease[]; current: TenantLease }) {
  const rentAgain = current.unit.site.isPublic ? `/sites/${current.unit.site.publicSlug}` : null;
  return (
    <PortalCard title="Mes box">
      <ul className="flex flex-col">
        {leases.map((l) => (
          <li key={l.id}>
            <Link
              href={`/espace?bail=${l.id}`}
              aria-current={l.id === current.id ? 'page' : undefined}
              className="flex items-center gap-3 border-b py-3 last:border-b-0"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[14px] leading-5 font-semibold">
                  Box {l.unit.reference} · {l.unit.site.name}
                </span>
                <span className="text-[12px] leading-4 text-muted-foreground">
                  {l.unit.areaM2 ? `${String(l.unit.areaM2).replace('.', ',')} m² · ` : ''}
                  {formatCents(l.monthlyRentCents)} par mois ·{' '}
                  {l.status === 'ACTIVE'
                    ? `depuis le ${formatDate(l.startDate)}`
                    : l.status === 'DRAFT'
                      ? 'bail en préparation'
                      : `terminé le ${formatDate(l.endDate ?? l.startDate)}`}
                </span>
              </span>
              {l.id === current.id ? (
                <span className="text-[12px] text-muted-foreground">Ouvert</span>
              ) : (
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              )}
            </Link>
          </li>
        ))}
      </ul>
      {rentAgain ? (
        <Button variant="outline" asChild>
          <Link href={rentAgain}>
            <Plus aria-hidden strokeWidth={1.5} />
            Louer un autre box
          </Link>
        </Button>
      ) : null}
    </PortalCard>
  );
}
