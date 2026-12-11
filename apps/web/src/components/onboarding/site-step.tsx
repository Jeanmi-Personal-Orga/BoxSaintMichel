'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Onboarding } from '@loumybox/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { RENTAL_MODE_OPTIONS } from '@/components/sites/site-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { api } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';
import { FormAlert, StepActions, StepHeading } from './step-parts';

const schema = z.object({
  name: z.string().trim().min(1, { error: 'Indiquez le nom du site.' }).max(120),
  address: z.string().trim().min(1, { error: 'Indiquez l’adresse du site.' }).max(300),
  rentalMode: z.enum(['REQUEST', 'DIRECT']),
});
type Values = z.infer<typeof schema>;
const FIELDS = ['name', 'address', 'rentalMode'] as const;

/** Étape 2 : le premier site (les autres s'ajoutent ensuite dans « Sites et box »). */
export function SiteStep({
  state,
  onBack,
  onSaved,
}: {
  state: Onboarding;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const { site, company } = state;
  const { register, handleSubmit, control, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: site?.name ?? '',
      address: site?.address ?? '',
      rentalMode: site?.rentalMode ?? 'REQUEST',
    },
  });

  const save = useMutation({
    mutationFn: (body: Values) =>
      site
        ? api(`/companies/${company.id}/sites/${site.id}`, { method: 'PATCH', body })
        : api(`/companies/${company.id}/sites`, { method: 'POST', body }),
    onSuccess: onSaved,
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
    <form
      noValidate
      onSubmit={handleSubmit((values) => {
        setFormError(null);
        save.mutate(values);
      })}
      className="flex max-w-[560px] flex-col gap-6"
    >
      <StepHeading title="Votre premier site">
        L’adresse où sont vos box. Vous ajouterez les autres sites ensuite.
      </StepHeading>
      <FormField
        label="Nom du site"
        autoFocus
        placeholder="Les Box du Moulin"
        error={formState.errors.name?.message}
        {...register('name')}
      />
      <FormField
        label="Adresse"
        autoComplete="street-address"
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
                  className="flex cursor-pointer items-start gap-3 rounded-md border bg-card p-4 font-normal has-[[data-state=checked]]:border-primary"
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
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <StepActions
        start={
          <Button type="button" variant="outline" onClick={onBack}>
            Retour
          </Button>
        }
        end={
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Enregistrement…' : 'Continuer'}
          </Button>
        }
      />
    </form>
  );
}
