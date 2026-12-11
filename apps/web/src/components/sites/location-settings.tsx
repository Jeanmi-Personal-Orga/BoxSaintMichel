'use client';

import type { RentalMode, Site, VisitSettings } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/page-header';
import { FormAlert } from '@/components/onboarding/step-parts';
import { RENTAL_MODE_OPTIONS } from '@/components/sites/site-form';
import { type Range, splitRanges, VisitFields } from '@/components/sites/visit-fields';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { api, ApiError, SERVER_MESSAGE } from '@/lib/api';
import { modeTexts } from '@/lib/public-site';
import { keys } from '@/lib/queries';

const card = 'flex flex-col gap-5 rounded-card border bg-card p-5 lg:p-6';

/**
 * « Location et visites » d'un site (maquettes « Web / G / 03 et 04 ») : mode de location et
 * visites, ce que voit le futur locataire, un seul « Enregistrer ».
 */
export function LocationSettings({
  companyId,
  companyName,
  site,
  settings,
  editable,
}: {
  companyId: string;
  companyName: string;
  site: Site;
  settings: VisitSettings;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<RentalMode>(site.rentalMode);
  const [visits, setVisits] = useState(settings);
  const [ranges, setRanges] = useState<[Range, Range]>(splitRanges(settings.timeRanges));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const off = !editable || saving;

  const timeRanges = ranges.filter((r) => r.start && r.end);
  const visitsChanged = JSON.stringify({ ...visits, timeRanges }) !== JSON.stringify(settings);
  const dirty = mode !== site.rentalMode || visitsChanged;

  function reset() {
    setMode(site.rentalMode);
    setVisits(settings);
    setRanges(splitRanges(settings.timeRanges));
    setError(null);
  }

  async function save() {
    setError(null);
    if (ranges.some((r) => Boolean(r.start) !== Boolean(r.end))) {
      return setError('Indiquez le début et la fin de chaque plage, ou laissez-la vide.');
    }
    setSaving(true);
    try {
      if (mode !== site.rentalMode) {
        await api(`/companies/${companyId}/sites/${site.id}`, {
          method: 'PATCH',
          body: { rentalMode: mode },
        });
      }
      if (visitsChanged) {
        await api<VisitSettings>(`/companies/${companyId}/sites/${site.id}/visit-settings`, {
          method: 'PUT',
          body: { ...visits, timeRanges, visitorInstructions: visits.visitorInstructions || null },
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.site(companyId, site.id) }),
        queryClient.invalidateQueries({ queryKey: keys.sites(companyId) }),
        queryClient.invalidateQueries({ queryKey: keys.visitSettings(companyId, site.id) }),
      ]);
      toast.success('Réglages enregistrés. La page publique du site est à jour.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : SERVER_MESSAGE);
    } finally {
      setSaving(false);
    }
  }

  const texts = modeTexts(mode, companyName);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Location et visites"
        description={`${site.name} · ${companyName} · ces réglages s’appliquent à la page publique du site`}
        action={
          editable ? (
            <>
              <Button variant="outline" disabled={!dirty || saving} onClick={reset}>
                Annuler
              </Button>
              <Button disabled={!dirty || saving} onClick={() => void save()}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </>
          ) : null
        }
      />
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <section className={card} aria-labelledby="mode-title">
            <h2 id="mode-title" className="font-serif text-[24px] leading-8">
              Mode de location
            </h2>
            <RadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as RentalMode)}
              disabled={off}
              className="gap-0 divide-y"
            >
              {RENTAL_MODE_OPTIONS.map((m) => (
                <Label
                  key={m.value}
                  className="flex cursor-pointer items-start gap-3 py-3 font-normal first:pt-0 last:pb-0"
                >
                  <RadioGroupItem value={m.value} className="mt-1" />
                  <span className="flex flex-col gap-1">
                    <span className="font-semibold">{m.label}</span>
                    <span className="text-[13px] text-muted-foreground">{m.hint}</span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </section>
          <section className={card} aria-labelledby="visits-title">
            <h2 id="visits-title" className="font-serif text-[24px] leading-8">
              Visites
            </h2>
            <VisitFields
              value={visits}
              ranges={ranges}
              disabled={off}
              onChange={setVisits}
              onRangesChange={setRanges}
            />
          </section>
        </div>
        <aside className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-card border bg-card p-5">
            <h2 className="text-[18px] leading-6 font-semibold">Ce que voit le futur locataire</h2>
            <span className="flex h-10 items-center justify-center rounded-md bg-primary text-[14px] font-medium text-primary-foreground">
              {texts.action}
            </span>
            {visits.isEnabled ? (
              <span className="flex h-10 items-center justify-center rounded-md border text-[14px] font-medium">
                Demander une visite
              </span>
            ) : null}
            <p className="text-[12px] text-muted-foreground">
              {texts.badge} ·{' '}
              {visits.isEnabled
                ? visits.requiresConfirmation
                  ? 'visites sur rendez-vous, confirmées par vous'
                  : 'visites réservées directement'
                : 'sans visite'}
            </p>
          </section>
          <p className="flex gap-3 rounded-card bg-sand-soft p-4 text-[13px] leading-5">
            <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden />
            {visits.isEnabled
              ? 'Chaque demande de visite arrive dans « Demandes et visites » et par email.'
              : 'Vous pouvez réactiver les visites à tout moment, sans perdre vos réglages.'}
          </p>
        </aside>
      </div>
    </div>
  );
}
