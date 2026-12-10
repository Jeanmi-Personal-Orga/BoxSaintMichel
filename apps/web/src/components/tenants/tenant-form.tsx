'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { BETA_PAYMENT_METHODS, type Tenant } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormSheet } from '@/components/app/form-sheet';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { ApiError, api } from '@/lib/api';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { PAYMENT_PREFERENCES, fullName } from '@/lib/labels';
import { keys } from '@/lib/queries';

const schema = z.object({
  firstName: z.string().trim().min(1, { error: 'Indiquez le prénom du locataire.' }).max(100),
  lastName: z.string().trim().min(1, { error: 'Indiquez le nom du locataire.' }).max(100),
  email: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez l’adresse email du locataire.' })
    .pipe(z.email({ error: 'Cette adresse email semble incomplète. Vérifiez-la.' })),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9 .()-]{6,20}$/.test(v), {
      error: 'Ce numéro semble incomplet. Vérifiez-le, par exemple 06 12 34 56 78.',
    }),
  address: z.string().trim().max(300, { error: 'L’adresse fait 300 caractères au plus.' }),
  paymentPreference: z.enum(BETA_PAYMENT_METHODS),
  isProfessional: z.boolean(),
});
type Values = z.infer<typeof schema>;
const FIELDS = Object.keys(schema.shape) as (keyof Values)[];

const toValues = (t?: Tenant): Values => ({
  firstName: t?.firstName ?? '',
  lastName: t?.lastName ?? '',
  email: t?.email ?? '',
  phone: t?.phone ?? '',
  address: t?.address ?? '',
  paymentPreference: t?.paymentPreference ?? 'TRANSFER',
  isProfessional: t?.isProfessional ?? false,
});

/** Ajout d'un locataire (sans `tenant`) ou modification de ses coordonnées. */
export function TenantFormSheet({
  companyId,
  tenant,
  open,
  onOpenChange,
  onCreated,
}: {
  companyId: string;
  tenant?: Tenant;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (tenant: Tenant) => void;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, control, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(tenant),
  });
  useResetOnOpen(open, tenant?.id ?? 'new', () => {
    reset(toValues(tenant));
    setFormError(null);
  });

  const save = useMutation({
    mutationFn: (v: Values) => {
      if (tenant) {
        const body = { ...v, phone: v.phone || null, address: v.address || null };
        return api<Tenant>(`/companies/${companyId}/tenants/${tenant.id}`, {
          method: 'PATCH',
          body,
        });
      }
      const { phone, address, ...rest } = v;
      return api<Tenant>(`/companies/${companyId}/tenants`, {
        method: 'POST',
        body: { ...rest, ...(phone ? { phone } : {}), ...(address ? { address } : {}) },
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: keys.tenants(companyId) });
      toast.success(
        tenant ? `Fiche de ${fullName(saved)} modifiée.` : `Locataire ${fullName(saved)} ajouté.`,
      );
      onOpenChange(false);
      if (!tenant) onCreated?.(saved);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'TENANT_EMAIL_TAKEN') {
        setError('email', { message: error.message });
        return setFormError(null);
      }
      setFormError(
        applyApiError(error, (path, message) => {
          const field = FIELDS.find((f) => f === path);
          if (field) setError(field, { message });
          return Boolean(field);
        }),
      );
    },
  });

  const e = formState.errors;
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tenant ? 'Modifier le locataire' : 'Ajouter un locataire'}
      formId={formId}
      submitLabel={tenant ? 'Enregistrer la fiche' : 'Ajouter le locataire'}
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
        <div className="grid gap-6 sm:grid-cols-2">
          <FormField
            label="Prénom"
            autoComplete="off"
            error={e.firstName?.message}
            {...register('firstName')}
          />
          <FormField
            label="Nom"
            autoComplete="off"
            error={e.lastName?.message}
            {...register('lastName')}
          />
        </div>
        <FormField
          label="Email"
          type="email"
          autoComplete="off"
          hint="Les quittances et les relances partent à cette adresse."
          error={e.email?.message}
          {...register('email')}
        />
        <FormField
          label="Téléphone (facultatif)"
          type="tel"
          autoComplete="off"
          error={e.phone?.message}
          {...register('phone')}
        />
        <FormField
          label="Adresse (facultative)"
          autoComplete="off"
          error={e.address?.message}
          {...register('address')}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[13px] leading-5 font-medium">
            Mode de paiement habituel
          </legend>
          <Controller
            control={control}
            name="paymentPreference"
            render={({ field }) => (
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                className="flex flex-wrap gap-3"
              >
                {BETA_PAYMENT_METHODS.map((m) => (
                  <Label
                    key={m}
                    className="flex cursor-pointer items-center gap-2 rounded-md border px-4 py-3 font-normal has-[[data-state=checked]]:border-primary"
                  >
                    <RadioGroupItem value={m} />
                    {PAYMENT_PREFERENCES[m]}
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
        </fieldset>
        <Controller
          control={control}
          name="isProfessional"
          render={({ field }) => (
            <Label className="flex cursor-pointer items-center justify-between gap-4 rounded-md border p-4 font-normal">
              <span className="flex flex-col gap-1">
                <span className="font-medium">Locataire professionnel</span>
                <span className="text-[13px] text-muted-foreground">
                  Une entreprise ou un artisan qui loue pour son activité.
                </span>
              </span>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </Label>
          )}
        />
      </form>
    </FormSheet>
  );
}
