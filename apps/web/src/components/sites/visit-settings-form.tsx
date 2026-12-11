'use client';

import { VISIT_DURATIONS, type VisitSettings } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError, SERVER_MESSAGE } from '@/lib/api';
import { keys, useVisitSettings } from '@/lib/queries';
import { cn } from 'cn';

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const NOTICES = [
  [2, '2 heures'],
  [12, '12 heures'],
  [24, '24 heures'],
  [48, '48 heures'],
] as const;
/** Plages du matin et de l'après-midi (maquette G / 03) ; vide = pas de visite. */
type Range = { start: string; end: string };
const EMPTY_RANGE: Range = { start: '', end: '' };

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
 * Réglages des visites d'un site (maquettes « Web / G / 03 et 04 ») : le bouton « Demander une
 * visite » de la page publique, les jours, plages, durée et délai, les consignes au visiteur.
 */
export function VisitSettingsForm({
  companyId,
  siteId,
  editable,
}: {
  companyId: string;
  siteId: string;
  editable: boolean;
}) {
  const query = useVisitSettings(companyId, siteId);
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <LoadingBlock lines={3} />;
  return (
    <Form
      key={JSON.stringify(query.data)}
      companyId={companyId}
      siteId={siteId}
      editable={editable}
      initial={query.data}
    />
  );
}

function Form({
  companyId,
  siteId,
  editable,
  initial,
}: {
  companyId: string;
  siteId: string;
  editable: boolean;
  initial: VisitSettings;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(initial);
  const morning = initial.timeRanges.find((r) => r.start < '13:00');
  const afternoon = initial.timeRanges.find((r) => r.start >= '13:00');
  const [ranges, setRanges] = useState<[Range, Range]>([
    morning ?? EMPTY_RANGE,
    afternoon ?? EMPTY_RANGE,
  ]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const off = !editable || saving;
  const set = <K extends keyof VisitSettings>(key: K, v: VisitSettings[K]) =>
    setValue((s) => ({ ...s, [key]: v }));

  async function save() {
    setError(null);
    const timeRanges = ranges.filter((r) => r.start && r.end);
    if (ranges.some((r) => Boolean(r.start) !== Boolean(r.end))) {
      return setError('Indiquez le début et la fin de chaque plage, ou laissez-la vide.');
    }
    setSaving(true);
    try {
      const saved = await api<VisitSettings>(
        `/companies/${companyId}/sites/${siteId}/visit-settings`,
        {
          method: 'PUT',
          body: { ...value, timeRanges, visitorInstructions: value.visitorInstructions || null },
        },
      );
      queryClient.setQueryData(keys.visitSettings(companyId, siteId), saved);
      await queryClient.invalidateQueries({ queryKey: keys.site(companyId, siteId) });
      toast.success(
        saved.isEnabled
          ? 'Visites enregistrées. Le bouton « Demander une visite » est sur la page publique.'
          : 'Visites désactivées sur la page publique.',
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : SERVER_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 rounded-card border bg-card p-5 lg:p-6">
      <div className="flex items-center gap-4">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">Proposer des visites</span>
          <span className="text-[13px] text-muted-foreground">
            Le bouton « Demander une visite » apparaît sur la page publique.
          </span>
        </span>
        <Switch
          checked={value.isEnabled}
          disabled={off}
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
              disabled={off}
              onCheckedChange={(c) => set('requiresConfirmation', c)}
              aria-label="Confirmer chaque visite moi-même"
            />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Jours de visite</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((label, i) => {
                const day = i + 1;
                const active = value.weekdays.includes(day);
                return (
                  <Choice
                    key={label}
                    active={active}
                    disabled={off}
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
              <fieldset key={label} className="flex flex-col gap-2">
                <legend className="mb-2 text-[13px] font-semibold">{label}</legend>
                <div className="flex items-center gap-2">
                  <Input
                    type="time"
                    aria-label={`${label} : début`}
                    value={ranges[i]!.start}
                    disabled={off}
                    onChange={(e) =>
                      setRanges((r) => {
                        const next = [...r] as [Range, Range];
                        next[i] = { ...next[i]!, start: e.target.value };
                        return next;
                      })
                    }
                  />
                  <span aria-hidden>–</span>
                  <Input
                    type="time"
                    aria-label={`${label} : fin`}
                    value={ranges[i]!.end}
                    disabled={off}
                    onChange={(e) =>
                      setRanges((r) => {
                        const next = [...r] as [Range, Range];
                        next[i] = { ...next[i]!, end: e.target.value };
                        return next;
                      })
                    }
                  />
                </div>
              </fieldset>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[13px] font-semibold">Durée d’une visite</legend>
              <div className="flex gap-2">
                {VISIT_DURATIONS.map((d) => (
                  <Choice
                    key={d}
                    active={value.durationMinutes === d}
                    disabled={off}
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
                disabled={off}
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
              disabled={off}
              placeholder="Par exemple : sonnez au portail, je vous attends devant le box B12."
              onChange={(e) => set('visitorInstructions', e.target.value)}
            />
            <p className="text-[12px] text-muted-foreground">
              Envoyées avec la confirmation, puis la veille avec le rappel.
            </p>
          </div>
        </>
      ) : null}
      {error ? <FormAlert>{error}</FormAlert> : null}
      {editable ? (
        <div className="flex justify-end">
          <Button disabled={saving} onClick={() => void save()}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
