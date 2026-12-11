'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { passwordSchema } from '@loumybox/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    error: 'Les deux mots de passe ne sont pas identiques.',
  });
type Values = z.infer<typeof schema>;

export function ResetForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit({ password }: Values) {
    setFormError(null);
    try {
      const res = await fetch('/api/session/password/reset', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify({ token, password }),
      });
      if (res.ok) return setDone(true);
      const body = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      if (body?.error?.code === 'RESET_LINK_INVALID') setExpired(true);
      setFormError(res.status < 500 && body?.error?.message ? body.error.message : SERVER_MESSAGE);
    } catch {
      setFormError(NETWORK_MESSAGE);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-md border bg-card px-4 py-3">
          Mot de passe changé. Connectez-vous avec le nouveau.
        </p>
        <Button asChild className="w-full">
          <Link href="/connexion">Se connecter</Link>
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <FormField
          label="Nouveau mot de passe"
          type="password"
          autoComplete="new-password"
          autoFocus
          hint="8 caractères au moins, dont un chiffre."
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <FormField
          label="Confirmer le mot de passe"
          type="password"
          autoComplete="new-password"
          error={formState.errors.confirm?.message}
          {...register('confirm')}
        />
      </div>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      {expired ? (
        <Link href="/mot-de-passe-oublie" className="font-semibold text-primary hover:underline">
          Demander un nouveau lien
        </Link>
      ) : (
        <Button type="submit" disabled={formState.isSubmitting} className="w-full">
          {formState.isSubmitting ? 'Enregistrement…' : 'Changer le mot de passe'}
        </Button>
      )}
    </form>
  );
}
