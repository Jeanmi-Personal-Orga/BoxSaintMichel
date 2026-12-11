import type { Payment } from '@loumybox/shared';
import { StatusBadge } from '@/components/app/status-badge';
import { formatCents, formatMonth, formatShortDate } from '@/lib/format';
import { PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/labels';

/** « Loyer de décembre 2026 » ou « Dépôt de garantie ». */
export const paymentLabel = (p: Pick<Payment, 'kind' | 'period' | 'dueDate'>) =>
  p.kind === 'DEPOSIT' ? 'Dépôt de garantie' : `Loyer de ${formatMonth(p.period ?? p.dueDate)}`;

/** Échéances : libellé, date due ou reçue, montant et statut. `context` précise la ligne (box…). */
export function PaymentList<P extends Payment>({
  payments,
  context,
}: {
  payments: P[];
  context?: (p: P) => string | null;
}) {
  return (
    <ul className="flex flex-col divide-y rounded-card border bg-card">
      {payments.map((p) => {
        const extra = context?.(p);
        return (
          <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <span className="min-w-0">
              {paymentLabel(p)}
              <span className="block text-[13px] text-muted-foreground">
                {extra ? `${extra} · ` : ''}
                {p.paidAt
                  ? `reçu le ${formatShortDate(p.paidAt)}${p.method ? ` · ${PAYMENT_METHODS[p.method].toLowerCase()}` : ''}`
                  : `dû le ${formatShortDate(p.dueDate)}`}
                {p.status === 'PARTIAL'
                  ? ` · ${formatCents(p.amountPaidCents)} reçus sur ${formatCents(p.amountDueCents)}`
                  : ''}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="tabular font-medium">{formatCents(p.amountDueCents)}</span>
              <StatusBadge tone={PAYMENT_STATUS[p.status].tone}>
                {PAYMENT_STATUS[p.status].label}
              </StatusBadge>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
