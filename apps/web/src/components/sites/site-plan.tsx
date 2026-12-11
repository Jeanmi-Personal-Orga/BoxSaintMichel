'use client';

import type { Unit } from '@loumybox/shared';
import { cn } from 'cn';
import { UNIT_STATUS } from '@/components/app/status-badge';

const tones = {
  libre: 'bg-status-libre/10 border-status-libre/50',
  attente: 'bg-status-attente/10 border-status-attente/60',
  occupe: 'bg-status-occupe/10 border-status-occupe/50',
  impaye: 'bg-status-impaye/10 border-status-impaye/60',
} as const;

/**
 * Plan d'un site (charte) : grille de box aux coins arrondis, couleur du statut en fond léger,
 * référence au centre. La grille défile dans son cadre, jamais la page.
 */
export function SitePlan({ units, onOpen }: { units: Unit[]; onOpen: (unit: Unit) => void }) {
  const placed = units.filter((u) => u.planX !== null && u.planY !== null);
  const unplaced = units.filter((u) => u.planX === null || u.planY === null);
  const columns = Math.max(0, ...placed.map((u) => u.planX!)) + 1;
  const rows = Math.max(0, ...placed.map((u) => u.planY!)) + 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4 text-[13px] text-muted-foreground" aria-hidden>
        {(['FREE', 'PENDING', 'OCCUPIED'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={cn('size-3 rounded-sm border', tones[UNIT_STATUS[s].tone])} />
            {UNIT_STATUS[s].label}
          </span>
        ))}
      </div>
      {placed.length > 0 ? (
        <div className="overflow-x-auto rounded-card border bg-card p-4">
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(64px, 1fr))`,
              gridTemplateRows: `repeat(${rows}, 64px)`,
              minWidth: columns * 72,
            }}
          >
            {placed.map((u) => {
              const status = UNIT_STATUS[u.status];
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onOpen(u)}
                  aria-label={`Box ${u.reference}, ${status.label.toLowerCase()}`}
                  style={{ gridColumn: u.planX! + 1, gridRow: u.planY! + 1 }}
                  className={cn(
                    'flex items-center justify-center rounded-lg border font-medium transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    tones[status.tone],
                  )}
                >
                  {u.reference}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {unplaced.length > 0 ? (
        <p className="text-[13px] text-muted-foreground">
          {placed.length > 0
            ? 'Sans position sur le plan : '
            : 'Aucun box n’a de position sur le plan. Indiquez-la dans chaque box : '}
          {unplaced.map((u, i) => (
            <span key={u.id}>
              {i > 0 ? ', ' : ''}
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => onOpen(u)}
              >
                {u.reference}
              </button>
            </span>
          ))}
          .
        </p>
      ) : null}
    </div>
  );
}
