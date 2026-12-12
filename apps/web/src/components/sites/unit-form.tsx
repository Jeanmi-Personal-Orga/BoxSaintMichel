'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Unit } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormSheet } from '@/components/app/form-sheet';
import { api } from '@/lib/api';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { centsToInput, parseArea, parseEuros } from '@/lib/money';

const euros = (missing: string) =>
  z
    .string()
    .trim()
    .min(1, { error: missing })
    .refine((v) => parseEuros(v) !== null, {
      error: 'Indiquez un montant en euros, par exemple 85 ou 85,50.',
    });
const position = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= 1000), {
    error: 'Indiquez un nombre entier entre 0 et 1000, ou laissez vide.',
  });

const schema = z.object({
  reference: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez la référence du box, par exemple A07.' })
    .max(20, {
      error: 'La référence fait 20 caractères au plus.',
    }),
  area: z.string().refine((v) => parseArea(v) !== undefined, {
    error: 'Indiquez la surface en m², par exemple 6 ou 6,5, ou laissez vide.',
  }),
  rent: euros('Indiquez le loyer mensuel du box.'),
  deposit: z
    .string()
    .trim()
    .refine((v) => v === '' || parseEuros(v) !== null, {
      error: 'Indiquez un montant en euros, par exemple 85, ou laissez vide.',
    }),
  planX: position,
  planY: position,
  accessCode: z.string().trim().max(50, { error: 'Le code fait 50 caractères au plus.' }),
});
type Values = z.infer<typeof schema>;

const toValues = (unit?: Unit): Values => ({
  reference: unit?.reference ?? '',
  area: unit?.areaM2 == null ? '' : String(unit.areaM2).replace('.', ','),
  rent: unit ? centsToInput(unit.monthlyRentCents) : '',
  deposit: unit ? centsToInput(unit.depositCents) : '',
  planX: unit?.planX == null ? '' : String(unit.planX),
  planY: unit?.planY == null ? '' : String(unit.planY),
  accessCode: '',
});

/** Erreurs de l'API → champs du formulaire. */
const API_FIELDS = {
  reference: 'reference',
  areaM2: 'area',
  monthlyRentCents: 'rent',
  depositCents: 'deposit',
  planX: 'planX',
  planY: 'planY',
  accessCode: 'accessCode',
} as const;

/** Ajout d'un box sur un site (sans `unit`) ou modification d'un box. */
export function UnitFormSheet({
  companyId,
  siteId,
  unit,
  open,
  onOpenChange,
}: {
  companyId: string;
  siteId: string;
  unit?: Unit;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(unit),
  });

  useResetOnOpen(open, unit?.id ?? 'new', () => {
    reset(toValues(unit));
    setFormError(null);
  });

  const save = useMutation({
    mutationFn: (v: Values) => {
      const body = {
        reference: v.reference.trim(),
        areaM2: parseArea(v.area) ?? null,
        monthlyRentCents: parseEuros(v.rent)!,
        depositCents: v.deposit === '' ? 0 : parseEuros(v.deposit)!,
        planX: v.planX === '' ? null : Number(v.planX),
        planY: v.planY === '' ? null : Number(v.planY),
      };
      if (unit) {
        return api<Unit>(`/companies/${companyId}/units/${unit.id}`, {
          method: 'PATCH',
          body: v.accessCode ? { ...body, accessCode: v.accessCode } : body,
        });
      }
      return api<Unit>(`/companies/${companyId}/sites/${siteId}/units`, { method: 'POST', body });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['companies', companyId] });
      toast.success(unit ? `Box ${saved.reference} modifié.` : `Box ${saved.reference} ajouté.`);
      onOpenChange(false);
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, (path, message) => {
          const field = API_FIELDS[path as keyof typeof API_FIELDS];
          if (field) setError(field, { message });
          return Boolean(field);
        }),
      ),
  });

  const e = formState.errors;
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={unit ? `Modifier le box ${unit.reference}` : 'Ajouter un box'}
      formId={formId}
      submitLabel={unit ? 'Enregistrer le box' : 'Ajouter le box'}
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
          label="Référence"
          placeholder="A07"
          error={e.reference?.message}
          {...register('reference')}
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            label="Loyer mensuel (€)"
            inputMode="decimal"
            className="tabular"
            error={e.rent?.message}
            {...register('rent')}
          />
          <FormField
            label="Dépôt de garantie (€)"
            inputMode="decimal"
            className="tabular"
            hint="Vide : pas de dépôt."
            error={e.deposit?.message}
            {...register('deposit')}
          />
        </div>
        <FormField
          label="Surface (m²)"
          inputMode="decimal"
          hint="Facultative."
          error={e.area?.message}
          {...register('area')}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] leading-5 font-medium">
            Position sur le plan (facultative)
          </legend>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              label="Colonne"
              inputMode="numeric"
              error={e.planX?.message}
              {...register('planX')}
            />
            <FormField
              label="Ligne"
              inputMode="numeric"
              error={e.planY?.message}
              {...register('planY')}
            />
          </div>
        </fieldset>
        {unit ? (
          <FormField
            label={unit.hasAccessCode ? 'Nouveau code d’accès' : 'Code d’accès'}
            autoComplete="off"
            hint={
              unit.hasAccessCode
                ? 'Un code est déjà enregistré. Laissez vide pour le garder. Un nouveau code est envoyé par email au locataire.'
                : 'Facultatif. Il est enregistré chiffré, et envoyé par email au locataire dès son premier paiement.'
            }
            error={e.accessCode?.message}
            {...register('accessCode')}
          />
        ) : null}
      </form>
    </FormSheet>
  );
}
