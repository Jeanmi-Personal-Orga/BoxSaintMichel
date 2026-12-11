import { Badge } from '@/components/ui/badge';
import { cn } from 'cn';

export type StatusTone = 'libre' | 'occupe' | 'attente' | 'impaye';

const dot: Record<StatusTone, string> = {
  libre: 'bg-status-libre',
  occupe: 'bg-status-occupe',
  attente: 'bg-status-attente',
  impaye: 'bg-status-impaye',
};

/**
 * Badge de statut de la charte : pastille pleine de la couleur du statut et fond teinté.
 * Les échéances, demandes et visites reprennent les quatre mêmes couleurs.
 */
export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: StatusTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Badge variant={tone} className={cn('gap-1.5 rounded-md px-2 py-1 font-medium', className)}>
      <span aria-hidden className={cn('size-2 rounded-full', dot[tone])} />
      {children}
    </Badge>
  );
}

/** Statuts d'un box (trois seulement : « impayé » est le statut d'une échéance). */
export const UNIT_STATUS: Record<
  'FREE' | 'PENDING' | 'OCCUPIED',
  { tone: StatusTone; label: string }
> = {
  FREE: { tone: 'libre', label: 'Libre' },
  PENDING: { tone: 'attente', label: 'En attente' },
  OCCUPIED: { tone: 'occupe', label: 'Occupé' },
};
