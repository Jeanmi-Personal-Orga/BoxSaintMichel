'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  SITE_ACCESS_DAYS,
  SITE_AMENITIES,
  SITE_AMENITY_LABELS,
  type Site,
  type SiteAccessDays,
  type SiteAmenity,
} from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormSheet } from '@/components/app/form-sheet';
import { SelectField } from '@/components/app/select-field';
import { SitePhotoField } from '@/components/sites/site-photo-field';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { keys } from '@/lib/queries';

const schema = z.object({
  name: z.string().trim().min(1, { error: 'Indiquez le nom du site.' }).max(120),
  address: z.string().trim().min(1, { error: 'Indiquez l’adresse du site.' }).max(300),
  rentalMode: z.enum(['REQUEST', 'DIRECT']),
  description: z
    .string()
    .trim()
    .max(2000, { error: 'La description est trop longue (2 000 caractères au plus).' }),
  isPublic: z.boolean(),
  accessDays: z.union([z.enum(SITE_ACCESS_DAYS), z.literal('')]),
  accessOpensAt: z.string(),
  accessClosesAt: z.string(),
  amenities: z.array(z.enum(SITE_AMENITIES)),
});
type Values = z.infer<typeof schema>;
const FIELDS = [
  'name',
  'address',
  'rentalMode',
  'description',
  'isPublic',
  'accessOpensAt',
  'accessClosesAt',
] as const;

/** Jours d'accès proposés (W19) ; « Non précisés » : rien n'est affiché. */
const ACCESS_DAYS_OPTIONS: { value: SiteAccessDays | ''; label: string }[] = [
  { value: '', label: 'Non précisés' },
  { value: 'EVERY_DAY', label: '7j/7' },
  { value: 'MON_SAT', label: 'Du lundi au samedi' },
  { value: 'MON_FRI', label: 'Du lundi au vendredi' },
];

export const RENTAL_MODE_OPTIONS = [
  {
    value: 'REQUEST',
    label: 'Demande de réservation',
    hint: 'Vous acceptez ou refusez chaque demande.',
  },
  { value: 'DIRECT', label: 'Location directe', hint: 'Le box est loué dès la demande envoyée.' },
] as const;

/** Création (sans `site`) ou modification d'un site. */
export function SiteFormSheet({
  companyId,
  site,
  open,
  onOpenChange,
  onCreated,
}: {
  companyId: string;
  site?: Site;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (site: Site) => void;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const defaults: Values = {
    name: site?.name ?? '',
    address: site?.address ?? '',
    rentalMode: site?.rentalMode ?? 'REQUEST',
    description: site?.description ?? '',
    isPublic: site?.isPublic ?? false,
    accessDays: site?.accessDays ?? '',
    accessOpensAt: site?.accessOpensAt ?? '',
    accessClosesAt: site?.accessClosesAt ?? '',
    amenities: site?.amenities ?? [],
  };
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });
  const { register, handleSubmit, control, reset, setError, formState, watch } = form;
  const accessDays = watch('accessDays');

  useResetOnOpen(open, site?.id ?? 'new', () => {
    reset(defaults);
    setFormError(null);
  });

  const save = useMutation({
    mutationFn: (values: Values) => {
      // Sans jours d'accès, pas d'heures : la page publique n'affiche rien plutôt qu'à moitié.
      const days = values.accessDays || null;
      const body = {
        ...values,
        description: values.description || null,
        accessDays: days,
        accessOpensAt: (days && values.accessOpensAt) || null,
        accessClosesAt: (days && values.accessClosesAt) || null,
      };
      if (site)
        return api<Site>(`/companies/${companyId}/sites/${site.id}`, { method: 'PATCH', body });
      const { name, address, rentalMode, description } = body;
      return api<Site>(`/companies/${companyId}/sites`, {
        method: 'POST',
        body: { name, address, rentalMode, description },
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: keys.sites(companyId) });
      toast.success(site ? `Site « ${saved.name} » modifié.` : `Site « ${saved.name} » ajouté.`);
      onOpenChange(false);
      if (!site) onCreated?.(saved);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, (path, message) => {
          const field = FIELDS.find((f) => f === path);
          if (field) setError(field, { message });
          return Boolean(field);
        }),
      ),
  });

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={site ? 'Modifier le site' : 'Ajouter un site'}
      formId={formId}
      submitLabel={site ? 'Enregistrer le site' : 'Ajouter le site'}
      submitting={save.isPending}
      error={formError}
    >
      <form
        id={formId}
        noValidate
        onSubmit={handleSubmit((values) => {
          setFormError(null);
          save.mutate(values);
        })}
        className="flex flex-col gap-6"
      >
        <FormField
          label="Nom du site"
          error={formState.errors.name?.message}
          {...register('name')}
        />
        <FormField
          label="Adresse"
          error={formState.errors.address?.message}
          {...register('address')}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[13px] leading-5 font-medium">Mode de location</legend>
          <Controller
            control={control}
            name="rentalMode"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange} className="gap-3">
                {RENTAL_MODE_OPTIONS.map((m) => (
                  <Label
                    key={m.value}
                    className="flex cursor-pointer items-start gap-3 rounded-md border p-4 font-normal has-[[data-state=checked]]:border-primary"
                  >
                    <RadioGroupItem value={m.value} className="mt-1" />
                    <span className="flex flex-col gap-1">
                      <span className="font-medium">{m.label}</span>
                      <span className="text-[13px] text-muted-foreground">{m.hint}</span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${formId}-description`} className="text-[13px] leading-5 font-medium">
            Description (facultative)
          </Label>
          <Textarea
            id={`${formId}-description`}
            rows={4}
            aria-invalid={formState.errors.description ? true : undefined}
            {...register('description')}
          />
          {formState.errors.description ? (
            <p className="text-[13px] text-destructive">{formState.errors.description.message}</p>
          ) : (
            <p className="text-[12px] leading-4 text-muted-foreground">
              Affichée sur la page publique, sous « Accès » : comment venir, où se garer…
            </p>
          )}
        </div>
        {site ? (
          <>
            <SitePhotoField companyId={companyId} site={site} />
            <fieldset className="flex flex-col gap-4">
              <legend className="mb-2 text-[13px] leading-5 font-medium">Horaires d’accès</legend>
              <SelectField label="Jours" {...register('accessDays')}>
                {ACCESS_DAYS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SelectField>
              {accessDays ? (
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    label="Ouverture"
                    type="time"
                    error={formState.errors.accessOpensAt?.message}
                    {...register('accessOpensAt')}
                  />
                  <FormField
                    label="Fermeture"
                    type="time"
                    error={formState.errors.accessClosesAt?.message}
                    {...register('accessClosesAt')}
                  />
                  <p className="col-span-2 -mt-2 text-[12px] leading-4 text-muted-foreground">
                    Laissez les heures vides pour un accès 24h/24. Affichés sur la page publique et
                    sous le code d’accès des locataires.
                  </p>
                </div>
              ) : null}
            </fieldset>
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-[13px] leading-5 font-medium">Équipements</legend>
              <Controller
                control={control}
                name="amenities"
                render={({ field }) => (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SITE_AMENITIES.map((a: SiteAmenity) => (
                      <label
                        key={a}
                        className="flex cursor-pointer items-center gap-3 rounded-md border p-3 text-[14px] leading-5 has-[:checked]:border-primary"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={field.value.includes(a)}
                          onChange={(e) =>
                            field.onChange(
                              e.target.checked
                                ? SITE_AMENITIES.filter((x) => x === a || field.value.includes(x))
                                : field.value.filter((x) => x !== a),
                            )
                          }
                        />
                        {SITE_AMENITY_LABELS[a]}
                      </label>
                    ))}
                  </div>
                )}
              />
            </fieldset>
          </>
        ) : null}
        {site ? (
          <Controller
            control={control}
            name="isPublic"
            render={({ field }) => (
              <Label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border p-4 font-normal">
                <span className="flex flex-col gap-1">
                  <span className="font-medium">Page publique en ligne</span>
                  <span className="text-[13px] text-muted-foreground">
                    Les visiteurs voient les box libres et peuvent en demander un.
                  </span>
                </span>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </Label>
            )}
          />
        ) : null}
      </form>
    </FormSheet>
  );
}
