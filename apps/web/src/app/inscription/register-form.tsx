'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema, passwordSchema } from '@loumybox/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { Button } from '@/components/ui/button';
import { NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';
import { safeNext } from '@/lib/navigation';

const formSchema = z.object({
  firstName: z.string().trim().min(1, { error: 'Indiquez votre prénom.' }).max(100),
  lastName: z.string().trim().min(1, { error: 'Indiquez votre nom.' }).max(100),
  email: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez votre adresse email.' })
    .pipe(
      z.string().refine((v) => emailSchema.safeParse(v).success, {
        error: 'Cette adresse email semble incomplète. Vérifiez-la.',
      }),
    ),
  password: passwordSchema,
  acceptTerms: z.boolean().refine((v) => v, {
    error: 'Acceptez les conditions d’utilisation pour créer votre compte.',
  }),
});
type FormValues = z.infer<typeof formSchema>;

/**
 * Création du compte, puis la prise en main (société, site, box, associés) ; ou, pour une
 * personne invitée, retour à l'invitation (`?suite=/invitations/…`, ou
 * `/invitation-locataire/…` avec `&email=`).
 */
export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('suite'), '/gestion/prise-en-main');
  const [formError, setFormError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    // Adresse d'une invitation (locataire) : déjà remplie, elle doit être la même.
    defaultValues: { acceptTerms: false, email: params.get('email') ?? '' },
  });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    let res: Response;
    try {
      res = await fetch('/api/session/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify(values),
      });
    } catch {
      setFormError(NETWORK_MESSAGE);
      return;
    }
    if (res.ok) {
      router.replace(next);
      router.refresh();
      return;
    }
    const body = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    if (body?.error?.code === 'EMAIL_TAKEN') {
      setError('email', {
        message: 'Un compte existe déjà avec cette adresse email. Connectez-vous.',
      });
      return;
    }
    setFormError(res.status < 500 && body?.error?.message ? body.error.message : SERVER_MESSAGE);
  }

  return (
    <form
      method="post"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Prénom"
            autoComplete="given-name"
            autoFocus
            error={errors.firstName?.message}
            {...register('firstName')}
          />
          <FormField
            label="Nom"
            autoComplete="family-name"
            error={errors.lastName?.message}
            {...register('lastName')}
          />
        </div>
        <FormField
          label="Adresse email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Mot de passe"
          type="password"
          autoComplete="new-password"
          hint="8 caractères au moins, dont un chiffre."
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              aria-invalid={errors.acceptTerms ? true : undefined}
              {...register('acceptTerms')}
            />
            <span>J’accepte les conditions d’utilisation de Loumybox.</span>
          </label>
          {errors.acceptTerms ? (
            <p className="text-[13px] leading-5 text-destructive">{errors.acceptTerms.message}</p>
          ) : null}
        </div>
      </div>
      {formError ? (
        <p
          role="alert"
          className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
        >
          {formError}
        </p>
      ) : null}
      <Button type="submit" disabled={!ready || isSubmitting} className="w-full">
        {isSubmitting ? 'Création du compte…' : 'Créer mon compte'}
      </Button>
    </form>
  );
}
