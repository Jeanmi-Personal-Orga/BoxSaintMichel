'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type Onboarding, siretSchema } from '@loumybox/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';
import { FormAlert, StepActions, StepHeading } from './step-parts';

export const LEGAL_FORMS = ['SCI', 'SARL', 'SAS', 'EURL', 'Entreprise individuelle'] as const;

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez le nom de votre société.' })
    .max(120, { error: 'Le nom fait 120 caractères au plus.' }),
  legalForm: z.string().min(1),
  siret: z
    .string()
    .trim()
    .refine((v) => v === '' || siretSchema.safeParse(v).success, {
      error: 'Le SIRET doit contenir 14 chiffres.',
    }),
});
type Values = z.infer<typeof schema>;
const FIELDS = ['name', 'legalForm', 'siret'] as const;

/** Étape 1 : crée la société (son créateur en devient propriétaire), ou la modifie au retour. */
export function CompanyStep({
  state,
  onSaved,
}: {
  state: Onboarding | null;
  onSaved: (companyId: string) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const company = state?.company;
  const { register, handleSubmit, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: company?.name ?? '',
      legalForm: company?.legalForm ?? 'SCI',
      siret: company?.siret ?? '',
    },
  });

  const save = useMutation({
    mutationFn: (values: Values) => {
      const body = { ...values, siret: values.siret || null };
      return company
        ? api<{ id: string }>(`/companies/${company.id}`, { method: 'PATCH', body })
        : api<{ id: string }>('/companies', { method: 'POST', body });
    },
    onSuccess: (saved) => onSaved(saved.id),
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
      <StepHeading title="Votre société">
        La société qui signe les baux et émet les quittances. Vous en serez le propriétaire.
      </StepHeading>
      <FormField
        label="Nom de la société"
        autoFocus
        placeholder="ABCSCI"
        error={formState.errors.name?.message}
        {...register('name')}
      />
      <SelectField label="Forme juridique" {...register('legalForm')}>
        {LEGAL_FORMS.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </SelectField>
      <FormField
        label="SIRET (facultatif)"
        inputMode="numeric"
        hint="14 chiffres. Il figurera sur les quittances ; vous pourrez l’ajouter plus tard."
        error={formState.errors.siret?.message}
        {...register('siret')}
      />
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <StepActions
        end={
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Enregistrement…' : 'Continuer'}
          </Button>
        }
      />
    </form>
  );
}
