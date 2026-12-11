import type { PaymentListItem } from '@loumybox/shared';
import { parisToday } from './format';

const DAY = 86_400_000;

/** Moins de 24 heures depuis la dernière relance : l'API refuse une nouvelle relance manuelle. */
export const remindedRecently = (
  p: Pick<PaymentListItem, 'lastReminderAt'>,
  now: Date = new Date(),
) => p.lastReminderAt !== null && now.getTime() - Date.parse(p.lastReminderAt) < DAY;

/** « Relancé aujourd’hui » ou « Relancé hier », en dates de Paris (relance de moins de 24 h). */
export function remindedLabel(p: Pick<PaymentListItem, 'lastReminderAt'>, now: Date = new Date()) {
  if (!p.lastReminderAt) return null;
  return parisToday(new Date(p.lastReminderAt)) === parisToday(now)
    ? 'Relancé aujourd’hui'
    : 'Relancé hier';
}
