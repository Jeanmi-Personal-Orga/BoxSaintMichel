'use client';

import type { PublicSite, PublicUnit } from '@loumybox/shared';
import Link from 'next/link';
import { useState } from 'react';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { formatCents } from '@/lib/format';
import { areaLabel, modeTexts, requestPath } from '@/lib/public-site';
import { cn } from 'cn';

/** Grille des box libres et fiche du box choisi, avec le bouton de demande. */
export function UnitPicker({ site, units }: { site: PublicSite; units: PublicUnit[] }) {
  const [selectedId, setSelectedId] = useState(units[0]?.id ?? null);
  const selected = units.find((u) => u.id === selectedId) ?? null;
  const texts = modeTexts(site.rentalMode, site.companyName);

  if (units.length === 0) {
    return (
      <div className="rounded-card border border-dashed bg-card p-6 lg:p-10">
        <p className="font-medium">Aucun box libre pour l’instant.</p>
        <p className="text-muted-foreground">
          Revenez bientôt : les box libérés apparaissent ici aussitôt.
        </p>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_308px]">
      <ul
        className="grid grid-cols-3 gap-2.5 rounded-card border bg-card p-4 sm:grid-cols-4 lg:grid-cols-6 lg:p-5"
        aria-label="Box libres"
      >
        {units.map((u) => {
          const active = u.id === selectedId;
          return (
            <li key={u.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(u.id)}
                className={cn(
                  'flex h-[52px] w-full flex-col items-center justify-center rounded-md border bg-status-libre-soft text-[13px] leading-4 transition-colors',
                  'border-status-libre/50 hover:border-primary',
                  active && 'border-2 border-primary',
                )}
              >
                <span className="font-semibold">{u.reference}</span>
                <span className="text-[11px] text-muted-foreground">
                  {areaLabel(u.areaM2) ?? formatCents(u.monthlyRentCents)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {selected ? (
        <aside className="flex flex-col gap-4 rounded-card border bg-card p-5" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[22px] leading-7">Box {selected.reference}</h3>
            <StatusBadge tone="libre">Libre</StatusBadge>
          </div>
          <p>
            <span className="text-[24px] leading-8 font-semibold">
              {formatCents(selected.monthlyRentCents)}
            </span>{' '}
            <span className="text-[12px] text-muted-foreground">par mois</span>
          </p>
          <dl className="flex flex-col text-[13px] leading-5">
            {[
              ['Surface', areaLabel(selected.areaM2) ?? '—'],
              [
                'Dépôt de garantie',
                selected.depositCents ? formatCents(selected.depositCents) : 'Aucun',
              ],
              ['Réservation', texts.detail],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between gap-3 border-b py-2.5 last:border-b-0"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <Button asChild>
            <Link href={requestPath(site.publicSlug, selected.id)}>{texts.action}</Link>
          </Button>
          <p className="text-[12px] leading-4 text-muted-foreground">
            Gratuit et sans engagement tant que la demande n’est pas acceptée.
          </p>
        </aside>
      ) : null}
    </div>
  );
}
