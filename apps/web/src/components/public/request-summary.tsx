import type { PublicSite, PublicUnit } from '@loumybox/shared';
import { Info } from 'lucide-react';
import { formatCents, formatDate } from '@/lib/format';
import { areaLabel, dueAtStart, modeTexts } from '@/lib/public-site';

/** Carte « Votre demande », à droite de chaque étape du tunnel. */
export function RequestSummary({
  site,
  unit,
  startDate,
}: {
  site: PublicSite;
  unit: PublicUnit;
  startDate: string;
}) {
  const area = areaLabel(unit.areaM2);
  const rows: [string, string][] = [
    ['Entrée souhaitée', startDate ? formatDate(`${startDate}T12:00:00Z`) : 'À préciser'],
    ['Loyer mensuel', formatCents(unit.monthlyRentCents)],
    ['Dépôt de garantie', unit.depositCents ? formatCents(unit.depositCents) : 'Aucun'],
  ];
  return (
    <aside className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-card border bg-card p-5">
        <h2 className="font-serif text-[24px] leading-8">Votre demande</h2>
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-secondary text-[13px] font-semibold">
            {unit.reference}
          </span>
          <span className="flex flex-col">
            <span className="text-[13px] leading-5 font-semibold">
              Box {unit.reference}
              {area ? ` · ${area}` : ''}
            </span>
            <span className="text-[12px] leading-4 text-muted-foreground">
              {site.name} · {site.companyName}
            </span>
          </span>
        </div>
        <dl className="flex flex-col text-[13px] leading-5">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-t py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <dt className="font-semibold">À régler à l’entrée</dt>
            <dd className="text-[20px] leading-7 font-semibold">{formatCents(dueAtStart(unit))}</dd>
          </div>
        </dl>
      </div>
      <p className="flex gap-3 rounded-card bg-sand-soft p-4 text-[13px] leading-5">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {modeTexts(site.rentalMode, site.companyName).note}
      </p>
    </aside>
  );
}
