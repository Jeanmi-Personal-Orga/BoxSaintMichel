'use client';

import { BETA_PAYMENT_METHODS, type PaymentDetail, type PaymentListItem } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { FormField } from '@/components/app/form-field';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { api, fileUrl } from '@/lib/api';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { daysLate, formatCents, formatDate, formatMonth, parisToday } from '@/lib/format';
import { fullName, PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/labels';
import { centsToInput, parseEuros } from '@/lib/money';
import { remindedRecently } from '@/lib/payments';
import { usePayment } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

type Method = (typeof BETA_PAYMENT_METHODS)[number];

/** « En retard · 12 j » sur la ligne, « En retard · 12 jours » dans le panneau. */
export function PaymentBadge({
  payment,
  long = false,
}: {
  payment: Pick<PaymentListItem, 'status' | 'dueDate'>;
  long?: boolean;
}) {
  const { tone, label } = PAYMENT_STATUS[payment.status];
  const days = payment.status === 'LATE' ? daysLate(payment.dueDate) : 0;
  const suffix = days > 0 ? ` · ${days} ${long ? (days > 1 ? 'jours' : 'jour') : 'j'}` : '';
  return (
    <StatusBadge tone={tone} className="rounded-full">
      {label}
      {suffix}
    </StatusBadge>
  );
}

/** « Loyer de décembre 2026 » ou « Dépôt de garantie ». */
export const paymentTitle = (p: Pick<PaymentListItem, 'kind' | 'period' | 'dueDate'>) =>
  p.kind === 'DEPOSIT' ? 'Dépôt de garantie' : `Loyer de ${formatMonth(p.period ?? p.dueDate)}`;

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="flex flex-col divide-y">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-[13px]">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Saisie d'un paiement reçu : mode, montant (le reste dû par défaut) et date de réception. */
function ConfirmForm({ payment, onDone }: { payment: PaymentDetail; onDone: () => void }) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const tenant = payment.lease.tenant;
  const remaining = payment.amountDueCents - payment.amountPaidCents;
  const preferred = (BETA_PAYMENT_METHODS as readonly string[]).includes(tenant.paymentPreference)
    ? (tenant.paymentPreference as Method)
    : null;
  const [method, setMethod] = useState<Method | null>(preferred);
  const [amount, setAmount] = useState(centsToInput(remaining));
  const [paidAt, setPaidAt] = useState(parisToday());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const cents = parseEuros(amount);
  const partial = cents !== null && cents < remaining;
  const what =
    payment.kind === 'DEPOSIT'
      ? 'Le reçu du dépôt de garantie'
      : partial
        ? 'Un reçu de paiement partiel'
        : `La quittance de ${formatMonth(payment.period ?? payment.dueDate)}`;

  const confirm = useMutation({
    mutationFn: (body: { amountCents: number; paidAt: string; method: Method }) =>
      api<PaymentDetail>(`/companies/${company.id}/payments/${payment.id}/confirm`, {
        method: 'POST',
        body,
      }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
      toast.success(
        updated.status === 'PAID'
          ? `Paiement de ${fullName(tenant)} marqué comme reçu. ${payment.kind === 'DEPOSIT' ? 'Reçu' : 'Quittance'} envoyé${payment.kind === 'DEPOSIT' ? '' : 'e'}.`
          : `Paiement partiel de ${fullName(tenant)} enregistré. Reçu envoyé.`,
      );
      onDone();
    },
    onError: (error) => {
      const fields: Record<string, string> = {};
      setFormError(
        applyApiError(error, (path, message) => {
          if (!['amountCents', 'paidAt', 'method'].includes(path)) return false;
          fields[path] = message;
          return true;
        }),
      );
      setErrors(fields);
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (!method) next.method = 'Choisissez le mode de paiement.';
        if (cents === null || cents === 0) next.amountCents = 'Indiquez le montant reçu.';
        else if (cents > remaining) next.amountCents = `Au plus ${formatCents(remaining)}.`;
        if (!paidAt) next.paidAt = 'Indiquez la date de réception.';
        else if (paidAt > parisToday()) next.paidAt = 'Indiquez une date passée ou celle du jour.';
        setErrors(next);
        setFormError(null);
        if (Object.keys(next).length > 0 || !method || cents === null) return;
        confirm.mutate({ amountCents: cents, paidAt, method });
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[13px] leading-5 font-semibold">
          Comment avez-vous reçu ce paiement ?
        </legend>
        <div role="radiogroup" aria-label="Mode de paiement" className="grid grid-cols-3 gap-2">
          {BETA_PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              onClick={() => {
                setMethod(m);
                setErrors(({ method: _, ...rest }) => rest);
              }}
              className="h-10 rounded-[10px] border bg-card text-[13px] font-medium outline-none hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-checked:border-[1.5px] aria-checked:border-primary aria-checked:text-primary"
            >
              {PAYMENT_METHODS[m]}
            </button>
          ))}
        </div>
        {errors.method ? (
          <p className="text-[13px] leading-5 text-destructive">{errors.method}</p>
        ) : null}
      </fieldset>
      <FormField
        label="Montant reçu"
        inputMode="decimal"
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
          setErrors(({ amountCents: _, ...rest }) => rest);
        }}
        error={errors.amountCents}
        hint={
          payment.amountPaidCents > 0
            ? `Déjà reçu : ${formatCents(payment.amountPaidCents)}. Reste dû : ${formatCents(remaining)}.`
            : undefined
        }
      />
      <FormField
        label="Date de réception"
        type="date"
        max={parisToday()}
        value={paidAt}
        onChange={(e) => {
          setPaidAt(e.target.value);
          setErrors(({ paidAt: _, ...rest }) => rest);
        }}
        error={errors.paidAt}
      />
      <p className="text-[12px] leading-4 text-muted-foreground">
        {what} part automatiquement à {tenant.firstName} après confirmation.
      </p>
      {formError ? (
        <p
          role="alert"
          className="rounded-md border border-status-impaye/40 bg-status-impaye-soft px-4 py-3"
        >
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={confirm.isPending}>
        {confirm.isPending ? 'Enregistrement…' : 'Marquer comme reçu'}
      </Button>
    </form>
  );
}

/**
 * Panneau d'une échéance (maquettes « Paiements · Thomas Leroy » et « Karim Haddad ») : en
 * retard, la relance ; à recevoir, la saisie du paiement ; payée, la quittance.
 */
export function PaymentSheet({
  paymentId,
  onOpenChange,
}: {
  paymentId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { company } = useCompany();
  const editable = canEdit(company);
  const query = usePayment(company.id, paymentId);
  const payment = query.data;
  const queryClient = useQueryClient();
  const [receiving, setReceiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  useResetOnOpen(paymentId !== null, paymentId ?? '', () => setReceiving(false));

  const remind = useMutation({
    mutationFn: () =>
      api<PaymentDetail>(`/companies/${company.id}/payments/${paymentId}/remind`, {
        method: 'POST',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['companies', company.id, 'payments'] });
      toast.success(`Relance envoyée à ${payment ? fullName(payment.lease.tenant) : ''}.`);
    },
    onError: (e) => toast.error(e.message),
  });

  const tenant = payment?.lease.tenant;
  const unpaid = payment ? payment.status !== 'PAID' : false;
  const recent = payment ? remindedRecently(payment) : false;
  const showForm = payment && editable && unpaid && (payment.status !== 'LATE' || receiving);

  const rows: [string, React.ReactNode][] = payment
    ? [
        ['Échéance', formatDate(payment.dueDate)],
        payment.status === 'PAID' || payment.method
          ? ['Mode', payment.method ? PAYMENT_METHODS[payment.method] : '—']
          : ['Mode préféré', PAYMENT_METHODS[tenant!.paymentPreference]],
        ...(payment.paidAt
          ? ([['Reçu le', formatDate(payment.paidAt)]] as [string, React.ReactNode][])
          : []),
        ...(payment.status === 'PARTIAL' || (payment.status === 'LATE' && payment.amountPaidCents)
          ? ([
              ['Déjà reçu', formatCents(payment.amountPaidCents)],
              ['Reste dû', formatCents(payment.amountDueCents - payment.amountPaidCents)],
            ] as [string, React.ReactNode][])
          : []),
        ...(unpaid
          ? ([
              [
                'Dernière relance',
                payment.lastReminderAt ? formatDate(payment.lastReminderAt) : 'Aucune',
              ],
            ] as [string, React.ReactNode][])
          : []),
        ...(payment.confirmedBy
          ? ([['Confirmé par', fullName(payment.confirmedBy)]] as [string, React.ReactNode][])
          : []),
        // Le numéro reste réservé après une annulation : affiché sur une échéance payée seulement.
        ...(payment.status === 'PAID' && payment.receiptNumber
          ? ([['Quittance', payment.receiptNumber]] as [string, React.ReactNode][])
          : []),
        ['Contact', tenant!.phone ?? tenant!.email],
      ]
    : [];

  return (
    <Sheet open={paymentId !== null} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-[440px]">
        {query.isError ? (
          <div className="p-6">
            <SheetTitle className="sr-only">Échéance</SheetTitle>
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : !payment || !tenant ? (
          <div className="p-6">
            <SheetTitle className="sr-only">Échéance</SheetTitle>
            <LoadingBlock />
          </div>
        ) : (
          <>
            <SheetHeader className="gap-1 px-8 pt-8 pb-4">
              <SheetTitle className="pr-8 font-serif text-[28px] leading-9 font-normal">
                {fullName(tenant)}
              </SheetTitle>
              <SheetDescription className="text-[13px] leading-5">
                Box {payment.lease.unit.reference} · {payment.lease.unit.site.name} ·{' '}
                {paymentTitle(payment)}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-8 pb-8">
              <div className="flex items-center justify-between gap-4">
                <span className="tabular text-[28px] leading-9 font-medium">
                  {formatCents(payment.amountDueCents)}
                </span>
                <PaymentBadge payment={payment} long />
              </div>
              <Rows rows={rows} />

              {editable && payment.status === 'LATE' ? (
                <div className="flex flex-col gap-3">
                  <div className="rounded-[14px] bg-sand-soft px-4 py-3 text-[13px] leading-5">
                    <p className="font-semibold">Relance par email</p>
                    <p className="mt-1 text-muted-foreground">
                      {tenant.firstName} reçoit un rappel du {paymentTitle(payment).toLowerCase()}{' '}
                      du box {payment.lease.unit.reference} (
                      {formatCents(payment.amountDueCents - payment.amountPaidCents)}), au ton du
                      retard atteint. Les réponses arrivent à {company.name}.
                    </p>
                  </div>
                  <Button disabled={recent || remind.isPending} onClick={() => remind.mutate()}>
                    {remind.isPending ? 'Envoi…' : `Relancer ${tenant.firstName}`}
                  </Button>
                  {recent ? (
                    <p className="text-[12px] leading-4 text-muted-foreground">
                      Relancé il y a moins de 24 heures : une relance par jour au plus.
                    </p>
                  ) : null}
                  {!receiving ? (
                    <Button variant="outline" onClick={() => setReceiving(true)}>
                      Marquer comme reçu
                    </Button>
                  ) : null}
                </div>
              ) : null}

              {showForm ? (
                <ConfirmForm payment={payment} onDone={() => onOpenChange(false)} />
              ) : null}

              {payment.status === 'PAID' || payment.receiptDocumentId ? (
                <div className="flex flex-col gap-3">
                  <Button variant="outline" asChild>
                    <a
                      href={fileUrl(`/companies/${company.id}/payments/${payment.id}/receipt`)}
                      download
                    >
                      <Download aria-hidden strokeWidth={1.5} />
                      {payment.status === 'PAID' && payment.kind === 'RENT'
                        ? 'Télécharger la quittance'
                        : 'Télécharger le reçu'}
                    </a>
                  </Button>
                  {company.role === 'OWNER' && payment.amountPaidCents > 0 ? (
                    <Button
                      variant="link"
                      className="h-auto self-start p-0 text-destructive"
                      onClick={() => setCancelling(true)}
                    >
                      Annuler la saisie
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <ConfirmDialog
              open={cancelling}
              onOpenChange={setCancelling}
              title="Annuler la saisie ?"
              description={`Tout ce qui a été saisi sur cette échéance est retiré, ${payment.kind === 'RENT' ? 'quittance ou reçu compris' : 'reçu compris'}. Elle redevient à recevoir, ou en retard si sa date est passée. Le locataire n’est pas prévenu.`}
              confirmLabel="Annuler la saisie"
              pendingLabel="Annulation…"
              onConfirm={async () => {
                await api(`/companies/${company.id}/payments/${payment.id}/cancel-confirmation`, {
                  method: 'POST',
                });
                await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
                toast.success('Saisie annulée.');
              }}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
