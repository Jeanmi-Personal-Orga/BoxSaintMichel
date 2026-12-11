'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema, type Onboarding } from '@loumybox/shared';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';
import { formatDate } from '@/lib/format';
import { FormAlert, StepActions, StepHeading } from './step-parts';

const ROLES = {
  PARTNER: { label: 'Associé', hint: 'consulte tout, sans rien modifier' },
  MANAGER: { label: 'Gestionnaire', hint: 'gère les box, les locataires et les loyers' },
} as const;

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez l’adresse email de la personne à inviter.' })
    .pipe(
      z.string().refine((v) => emailSchema.safeParse(v).success, {
        error: 'Cette adresse email semble incomplète. Vérifiez-la.',
      }),
    ),
  role: z.enum(['PARTNER', 'MANAGER']),
});
type Values = z.infer<typeof schema>;

/** Étape 4, facultative : inviter les associés (lecture seule) ou un gestionnaire. */
export function PartnersStep({
  state,
  onBack,
  onChanged,
  onFinish,
  finishing,
}: {
  state: Onboarding;
  onBack: () => void;
  onChanged: () => Promise<unknown>;
  onFinish: () => void;
  finishing: boolean;
}) {
  const companyId = state.company.id;
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, reset, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', role: 'PARTNER' },
  });

  const invite = useMutation({
    mutationFn: (body: Values) =>
      api(`/companies/${companyId}/invitations`, { method: 'POST', body }),
    onSuccess: async (_, values) => {
      await onChanged();
      toast.success(`Invitation envoyée à ${values.email}.`);
      reset({ email: '', role: values.role });
    },
    onError: (error) =>
      setFormError(
        applyApiError(error, (path, message) => {
          if (path !== 'email' && path !== 'role') return false;
          setError(path, { message });
          return true;
        }),
      ),
  });

  const cancel = useMutation({
    mutationFn: (id: string) =>
      api(`/companies/${companyId}/invitations/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await onChanged();
      toast.success('Invitation annulée.');
    },
    onError: (e) => toast.error(e.message),
  });

  const invited = state.invitations;

  return (
    <div className="flex max-w-[640px] flex-col gap-6">
      <StepHeading title="Vos associés">
        Invitez les associés de {state.company.name} : ils suivent les box et les loyers.
        Facultatif, vous pourrez le faire plus tard depuis votre compte.
      </StepHeading>

      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setFormError(null);
          invite.mutate(values);
        })}
        className="flex flex-col gap-4 rounded-card border bg-card p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <FormField
            label="Adresse email"
            type="email"
            autoComplete="off"
            error={formState.errors.email?.message}
            {...register('email')}
          />
          <SelectField label="Rôle" {...register('role')}>
            {Object.entries(ROLES).map(([value, r]) => (
              <option key={value} value={value}>
                {r.label}
              </option>
            ))}
          </SelectField>
        </div>
        <p className="text-[12px] leading-4 text-muted-foreground">
          Associé : {ROLES.PARTNER.hint}. Gestionnaire : {ROLES.MANAGER.hint}. Le lien reçu par
          email est valable 7 jours.
        </p>
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Button type="submit" variant="outline" className="self-start" disabled={invite.isPending}>
          {invite.isPending ? 'Envoi…' : 'Envoyer l’invitation'}
        </Button>
      </form>

      {invited.length > 0 ? (
        <section className="flex flex-col gap-2" aria-label="Invitations envoyées">
          <p className="text-[13px] leading-5 font-semibold">Invitations envoyées</p>
          <ul className="rounded-card border bg-card px-4 sm:px-6">
            {invited.map((i) => (
              <li key={i.id} className="flex items-center gap-3 border-b py-3 last:border-b-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{i.email}</span>
                  <span className="text-[12px] leading-4 text-muted-foreground">
                    {ROLES[i.role as keyof typeof ROLES]?.label ?? 'Propriétaire'} · valable
                    jusqu’au {formatDate(i.expiresAt)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Annuler l’invitation de ${i.email}`}
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(i.id)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <StepActions
        start={
          <>
            <Button variant="outline" onClick={onBack}>
              Retour
            </Button>
            {invited.length === 0 ? (
              <Button variant="link" className="px-0" disabled={finishing} onClick={onFinish}>
                Passer cette étape
              </Button>
            ) : null}
          </>
        }
        end={
          <Button disabled={finishing} onClick={onFinish}>
            {finishing ? 'Un instant…' : 'Terminer et voir le tableau de bord'}
          </Button>
        }
      />
    </div>
  );
}
