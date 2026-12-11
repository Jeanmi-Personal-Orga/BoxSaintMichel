'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Lease, UnitDetail } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormSheet } from '@/components/app/form-sheet';
import { SelectField } from '@/components/app/select-field';
import { TenantFormSheet } from '@/components/tenants/tenant-form';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { dayInput, parisToday } from '@/lib/format';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { fullName } from '@/lib/labels';
import { centsToInput, parseEuros } from '@/lib/money';
import { useTenants } from '@/lib/queries';

const amount = (missing: string) =>
  z
    .string()
    .trim()
    .min(1, { error: missing })
    .refine((v) => parseEuros(v) !== null, {
      error: 'Indiquez un montant en euros, par exemple 85 ou 85,50.',
    });

const schema = z
  .object({
    tenantId: z.string().min(1, { error: 'Choisissez le locataire.' }),
    startDate: z.iso.date({ error: 'Indiquez la date de début du bail.' }),
    endDate: z.union([z.literal(''), z.iso.date({ error: 'Date invalide.' })]),
    rent: amount('Indiquez le loyer mensuel.'),
    deposit: amount('Indiquez le dépôt de garantie, ou 0.'),
    paymentDay: z.string(),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    error: 'La date de fin doit suivre la date de début.',
    path: ['endDate'],
  });
type Values = z.infer<typeof schema>;

const API_FIELDS = {
  tenantId: 'tenantId',
  startDate: 'startDate',
  endDate: 'endDate',
  monthlyRentCents: 'rent',
  depositCents: 'deposit',
  paymentDay: 'paymentDay',
} as const;

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

/**
 * Création d'un bail en préparation sur un box (sans `lease`), ou modification d'un bail en
 * préparation. Loyer et dépôt du box sont proposés ; le jour de paiement va du 1 au 28.
 */
export function LeaseFormSheet({
  companyId,
  unit,
  lease,
  open,
  onOpenChange,
}: {
  companyId: string;
  unit: UnitDetail;
  lease?: Lease;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const formId = useId();
  const queryClient = useQueryClient();
  const tenants = useTenants(companyId);
  const [formError, setFormError] = useState<string | null>(null);
  const [addingTenant, setAddingTenant] = useState(false);
  const toValues = (): Values => ({
    tenantId: lease?.tenantId ?? '',
    startDate: lease ? dayInput(lease.startDate) : parisToday(),
    endDate: lease ? dayInput(lease.endDate) : '',
    rent: centsToInput(lease?.monthlyRentCents ?? unit.monthlyRentCents),
    deposit: centsToInput(lease?.depositCents ?? unit.depositCents),
    paymentDay: String(lease?.paymentDay ?? 1),
  });
  const { register, handleSubmit, reset, setError, setValue, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(),
  });
  useResetOnOpen(open, lease?.id ?? `new-${unit.id}`, () => {
    reset(toValues());
    setFormError(null);
  });

  const save = useMutation({
    mutationFn: (v: Values) => {
      const body = {
        startDate: v.startDate,
        endDate: v.endDate || null,
        monthlyRentCents: parseEuros(v.rent)!,
        depositCents: parseEuros(v.deposit)!,
        paymentDay: Number(v.paymentDay),
      };
      if (lease) {
        return api<Lease>(`/companies/${companyId}/leases/${lease.id}`, {
          method: 'PATCH',
          body,
        });
      }
      return api<Lease>(`/companies/${companyId}/leases`, {
        method: 'POST',
        body: { ...body, unitId: unit.id, tenantId: v.tenantId },
      });
    },
    onSuccess: async (saved) => {
      // Box (statut), bail, locataire : tout ce qui touche la société.
      await queryClient.invalidateQueries({ queryKey: ['companies', companyId] });
      toast.success(
        lease
          ? `Bail du box ${saved.unit.reference} modifié.`
          : `Bail du box ${saved.unit.reference} créé pour ${fullName(saved.tenant)}.`,
      );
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
    <>
      <FormSheet
        open={open}
        onOpenChange={onOpenChange}
        title={lease ? 'Modifier le bail' : 'Créer un bail'}
        description={`Box ${unit.reference} · ${unit.site.name}`}
        formId={formId}
        submitLabel={lease ? 'Enregistrer le bail' : 'Créer le bail'}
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
          {lease ? (
            <p>
              Locataire : <span className="font-medium">{fullName(lease.tenant)}</span>
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <SelectField
                label="Locataire"
                error={e.tenantId?.message}
                disabled={!tenants.data}
                {...register('tenantId')}
              >
                <option value="">{tenants.data ? 'Choisir un locataire' : 'Chargement…'}</option>
                {tenants.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {fullName(t)} · {t.email}
                  </option>
                ))}
              </SelectField>
              <Button
                type="button"
                variant="link"
                className="h-auto self-start p-0"
                onClick={() => setAddingTenant(true)}
              >
                <UserPlus aria-hidden strokeWidth={1.5} />
                Ajouter un nouveau locataire
              </Button>
            </div>
          )}
          <div className="grid gap-6 sm:grid-cols-2">
            <FormField
              label="Début du bail"
              type="date"
              error={e.startDate?.message}
              {...register('startDate')}
            />
            <FormField
              label="Fin (facultative)"
              type="date"
              hint="Vide : sans date de fin."
              error={e.endDate?.message}
              {...register('endDate')}
            />
          </div>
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
              error={e.deposit?.message}
              {...register('deposit')}
            />
          </div>
          <SelectField
            label="Jour de paiement du loyer"
            hint="Du 1 au 28, pour exister chaque mois."
            error={e.paymentDay?.message}
            {...register('paymentDay')}
          >
            {DAYS.map((d) => (
              <option key={d} value={d}>
                Le {d === 1 ? '1er' : d} du mois
              </option>
            ))}
          </SelectField>
          <p className="text-[13px] text-muted-foreground">
            Le bail reste en préparation jusqu’à son activation : rien n’est encore dû.
          </p>
        </form>
      </FormSheet>
      {lease ? null : (
        <TenantFormSheet
          companyId={companyId}
          open={addingTenant}
          onOpenChange={setAddingTenant}
          onCreated={async (t) => {
            await tenants.refetch();
            setValue('tenantId', t.id, { shouldValidate: true });
          }}
        />
      )}
    </>
  );
}
