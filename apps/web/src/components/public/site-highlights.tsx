import {
  CalendarDays,
  Car,
  Cctv,
  Clock,
  KeyRound,
  Lightbulb,
  LockKeyhole,
  type LucideIcon,
  Plug,
  ShoppingCart,
} from 'lucide-react';
import type { Highlight } from '@/lib/public-site';

const ICONS: Record<Highlight['icon'], LucideIcon> = {
  access: KeyRound,
  CODE_GATE: LockKeyhole,
  VIDEO_SURVEILLANCE: Cctv,
  LIGHTING: Lightbulb,
  VEHICLE_ACCESS: Car,
  TROLLEYS: ShoppingCart,
  POWER_OUTLET: Plug,
  visits: Clock,
  notice: CalendarDays,
};

/** Atouts du site, sous sa photo (maquette « Web / E / 01 ») : horaires, équipements, visites. */
export function SiteHighlights({ highlights }: { highlights: Highlight[] }) {
  return (
    <ul
      aria-label="Le site"
      className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-[13px] leading-5"
    >
      {highlights.map((h) => {
        const Icon = ICONS[h.icon];
        return (
          <li key={h.icon} className="flex items-center gap-2">
            <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
            {h.text}
          </li>
        );
      })}
    </ul>
  );
}
