'use client';

import { VISIT_DURATIONS, type VisitSettings } from '@loumybox/shared';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from 'cn';

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const NOTICES = [
  [2, '2 heures'],
  [12, '12 heures'],
  [24, '24 heures'],
  [48, '48 heures'],
] as const;
/** Plages du matin et de l'après-midi (maquette G / 03) ; vide = pas de visite. */
export type Range = { start: string; end: string };
const EMPTY_RANGE: Range = { start: '', end: '' };

/** Plages du matin et de l'après-midi lues dans les réglages. */
export const splitRanges = (ranges: Range[]): [Range, Range] => [
  ranges.find((r) => r.start < '13:00') ?? EMPTY_RANGE,
  ranges.find((r) => r.start >= '13:00') ?? EMPTY_RANGE,
];

function Choice({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded-lg border px-3 py-2 text-[13px] font-semibold disabled:opacity-60',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-card hover:border-primary/40',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Champs des visites d'un site (maquettes « Web / G / 03 et 04 ») : proposer des visites,
 * confirmation, jours, plages, durée, délai, consignes. Désactivées, les réglages sont gardés.
 */
export function VisitFields({
  value,
  ranges,
  disabled,
  onChange,
  onRangesChange,
}: {
  value: VisitSettings;
  ranges: [Range, Range];
  disabled: boolean;
  onChange: (value: VisitSettings) => void;
  onRangesChange: (ranges: [Range, Range]) => void;
}) {
  const set = <K extends keyof VisitSettings>(key: K, v: VisitSettings[K]) =>
    onChange({ ...value, [key]: v });
  const setRange = (i: number, key: keyof Range, v: string) => {
    const next = [...ranges] as [Range, Range];
    next[i] = { ...next[i]!, [key]: v };
    onRangesChange(next);
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">Proposer des visites</span>
          <span className="text-[13px] text-muted-foreground">
            {value.isEnabled
              ? 'Le bouton « Demander une visite » apparaît sur la page publique.'
              : 'Désactivé : la page publique n’affiche aucune visite.'}
          </span>
        </span>
        <Switch
          checked={value.isEnabled}
          disabled={disabled}
          onCheckedChange={(c) => set('isEnabled', c)}
          aria-label="Proposer des visites"
        />
      </div>
      {value.isEnabled ? (
        <>
          <div className="flex items-center gap-4 border-t pt-5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">Confirmer chaque visite moi-même</span>
              <span className="text-[13px] text-muted-foreground">
                Sinon, les créneaux libres sont réservés directement.
              </span>
            </span>
            <Switch
              checked={value.requiresConfirmation}
              disabled={disabled}
              onCheckedChange={(c) => set('requiresConfirmation', c)}
              aria-label="Confirmer chaque visite moi-même"
            />
          </div>
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Jours de visite</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((label, i) => {
                const day = i + 1;
                const active = value.weekdays.includes(day);
                return (
                  <Choice
                    key={label}
                    active={active}
                    disabled={disabled}
                    onClick={() =>
                      set(
                        'weekdays',
                        active
                          ? value.weekdays.filter((d) => d !== day)
                          : [...value.weekdays, day].sort(),
                      )
                    }
                  >
                    {label}
                  </Choice>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            {(['Matin', 'Après-midi'] as const).map((label, i) => (
              <fieldset key={label} className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-[13px] font-semibold">{label}</legend>
                <div className="flex items-center gap-2">
                  <Input
                    type="time"
                    aria-label={`${label} : début`}
                    value={ranges[i]!.start}
                    disabled={disabled}
                    onChange={(e) => setRange(i, 'start', e.target.value)}
                  />
                  <span aria-hidden>–</span>
                  <Input
                    type="time"
                    aria-label={`${label} : fin`}
                    value={ranges[i]!.end}
                    disabled={disabled}
                    onChange={(e) => setRange(i, 'end', e.target.value)}
                  />
                </div>
              </fieldset>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-2 text-[13px] font-semibold">Durée d’une visite</legend>
              <div className="flex gap-2">
                {VISIT_DURATIONS.map((d) => (
                  <Choice
                    key={d}
                    active={value.durationMinutes === d}
                    disabled={disabled}
                    onClick={() => set('durationMinutes', d)}
                  >
                    {d} min
                  </Choice>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-col gap-2">
              <Label htmlFor="visit-notice" className="text-[13px] font-semibold">
                Délai minimum avant une visite
              </Label>
              <select
                id="visit-notice"
                value={value.minNoticeHours}
                disabled={disabled}
                onChange={(e) => set('minNoticeHours', Number(e.target.value))}
                className="h-10 rounded-md border bg-card px-3 text-[14px]"
              >
                {NOTICES.map(([hours, label]) => (
                  <option key={hours} value={hours}>
                    {label}
                  </option>
                ))}
                {NOTICES.some(([h]) => h === value.minNoticeHours) ? null : (
                  <option value={value.minNoticeHours}>{value.minNoticeHours} heures</option>
                )}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="visit-instructions" className="text-[13px] font-semibold">
              Consignes envoyées au visiteur
            </Label>
            <Textarea
              id="visit-instructions"
              value={value.visitorInstructions ?? ''}
              maxLength={1000}
              disabled={disabled}
              placeholder="Par exemple : sonnez au portail, je vous attends devant le box B12."
              onChange={(e) => set('visitorInstructions', e.target.value)}
            />
            <p className="text-[12px] text-muted-foreground">
              Envoyées avec la confirmation, puis la veille avec le rappel.
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
