'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema } from '@loumybox/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { Button } from '@/components/ui/button';
import { NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';
import { safeNext } from '@/lib/navigation';

// Textes de la charte éditoriale, les mêmes que dans l'app mobile.
const formSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez votre adresse email.' })
    .pipe(
      z.string().refine((v) => emailSchema.safeParse(v).success, {
        error: 'Cette adresse email semble incomplète. Vérifiez-la.',
      }),
    ),
  password: z.string().min(1, { error: 'Indiquez votre mot de passe.' }),
});
type FormValues = z.infer<typeof formSchema>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [formError, setFormError] = useState<string | null>(
    params.get('expiree') ? 'Votre session a expiré. Reconnectez-vous pour continuer.' : null,
  );
  // Avant le chargement de React, un envoi passerait par le navigateur seul : bouton inactif.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema) });

  async function onSubmit(values: FormValues) {
    setFormError(null);
    let res: Response;
    try {
      res = await fetch('/api/session/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify(values),
      });
    } catch {
      setFormError(NETWORK_MESSAGE);
      return;
    }
    if (res.ok) {
      router.replace(safeNext(params.get('suite')));
      router.refresh();
      return;
    }
    const body = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    const code = body?.error?.code;
    setFormError(
      code === 'INVALID_CREDENTIALS'
        ? 'Email ou mot de passe incorrect. Vérifiez-les, puis réessayez.'
        : res.status < 500 && body?.error?.message
          ? body.error.message
          : SERVER_MESSAGE,
    );
  }

  return (
    // method="post" : même envoyé par le navigateur seul, le mot de passe ne va jamais dans l'adresse.
    <form
      method="post"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-4">
        <FormField
          label="Adresse email"
          type="email"
          autoComplete="username"
          autoFocus
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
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
        {isSubmitting ? 'Connexion…' : 'Se connecter'}
      </Button>
      <Link
        href="/mot-de-passe-oublie"
        className="self-start text-[13px] font-semibold text-primary hover:underline"
      >
        Mot de passe oublié ?
      </Link>
    </form>
  );
}

/** « Créer un compte », en gardant la page où aller ensuite (une invitation, par exemple). */
export function RegisterLink() {
  const next = useSearchParams().get('suite');
  const href = next ? `/inscription?suite=${encodeURIComponent(next)}` : '/inscription';
  return (
    <p className="text-muted-foreground">
      Nouveau sur Loumybox ?{' '}
      <Link href={href} className="font-semibold text-primary hover:underline">
        Créer un compte
      </Link>
    </p>
  );
}
