import type { UnitCounts } from '@loumybox/shared';
import { StatusBadge } from '@/components/app/status-badge';

/** Nombre de box libres, en attente et occupés d'un site. */
export function UnitCountBadges({ counts }: { counts: UnitCounts }) {
  return (
    <div className="flex flex-wrap gap-2">
      <StatusBadge tone="libre">
        {counts.FREE} libre{counts.FREE > 1 ? 's' : ''}
      </StatusBadge>
      <StatusBadge tone="attente">{counts.PENDING} en attente</StatusBadge>
      <StatusBadge tone="occupe">
        {counts.OCCUPIED} occupé{counts.OCCUPIED > 1 ? 's' : ''}
      </StatusBadge>
    </div>
  );
}
