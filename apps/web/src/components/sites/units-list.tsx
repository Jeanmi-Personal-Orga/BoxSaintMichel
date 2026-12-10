'use client';

import type { Unit } from '@loumybox/shared';
import { ChevronRight } from 'lucide-react';
import { StatusBadge, UNIT_STATUS } from '@/components/app/status-badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCents } from '@/lib/format';

const area = (u: Unit) => (u.areaM2 ? `${String(u.areaM2).replace('.', ',')} m²` : '—');

/** Box d'un site : cartes empilées sur téléphone et tablette, tableau à partir de 1024 px. */
export function UnitsList({ units, onOpen }: { units: Unit[]; onOpen: (unit: Unit) => void }) {
  return (
    <>
      <ul className="flex flex-col gap-2 lg:hidden">
        {units.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => onOpen(u)}
              className="flex w-full items-center gap-4 rounded-card border bg-card p-4 text-left hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-medium">Box {u.reference}</span>
                <span className="text-[13px] text-muted-foreground">
                  <span className="tabular">{formatCents(u.monthlyRentCents)}</span> par mois ·{' '}
                  {area(u)}
                </span>
              </span>
              <StatusBadge tone={UNIT_STATUS[u.status].tone}>
                {UNIT_STATUS[u.status].label}
              </StatusBadge>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="hidden rounded-card border bg-card lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              {['Box', 'Surface', 'Loyer', 'Dépôt', 'Statut'].map((h, i) => (
                <TableHead
                  key={h}
                  className={`h-11 text-xs font-medium tracking-wide text-muted-foreground uppercase ${i === 2 || i === 3 ? 'text-right' : ''} ${i === 0 ? 'pl-6' : ''}`}
                >
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {units.map((u) => (
              <TableRow key={u.id} className="cursor-pointer" onClick={() => onOpen(u)}>
                <TableCell className="pl-6">
                  <button
                    type="button"
                    className="font-medium hover:underline focus-visible:underline focus-visible:outline-none"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(u);
                    }}
                  >
                    Box {u.reference}
                  </button>
                </TableCell>
                <TableCell>{area(u)}</TableCell>
                <TableCell className="tabular text-right">
                  {formatCents(u.monthlyRentCents)}
                </TableCell>
                <TableCell className="tabular text-right">
                  {u.depositCents ? formatCents(u.depositCents) : '—'}
                </TableCell>
                <TableCell>
                  <StatusBadge tone={UNIT_STATUS[u.status].tone}>
                    {UNIT_STATUS[u.status].label}
                  </StatusBadge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
