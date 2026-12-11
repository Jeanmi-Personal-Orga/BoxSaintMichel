'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema } from '@loumybox/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';

const schema = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: 'Indiquez votre adresse email.' })
    .refine((v) => emailSchema.safeParse(v).success, {
      error: 'Cette adresse email semble incomplète. Vérifiez-la.',
    }),
});
type Values = z.infer<typeof schema>;

export function ForgotForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit({ email }: Values) {
    setFormError(null);
    try {
      const res = await fetch('/api/session/password/forgot', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        return setFormError('Trop de demandes. Réessayez dans quelques minutes.');
      }
      if (!res.ok) return setFormError(SERVER_MESSAGE);
      setSentTo(email);
    } catch {
      setFormError(NETWORK_MESSAGE);
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-md border bg-card px-4 py-3">
          Si un compte existe pour {sentTo}, un email vient de partir avec un lien valable une
          heure. Pensez à regarder dans les indésirables.
        </p>
        <Link href="/connexion" className="font-semibold text-primary hover:underline">
          Retour à la connexion
        </Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      <FormField
        label="Adresse email"
        type="email"
        autoComplete="email"
        autoFocus
        error={formState.errors.email?.message}
        {...register('email')}
      />
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Button type="submit" disabled={formState.isSubmitting} className="w-full">
        {formState.isSubmitting ? 'Envoi…' : 'Recevoir le lien'}
      </Button>
      <Link href="/connexion" className="font-semibold text-primary hover:underline">
        Retour à la connexion
      </Link>
    </form>
  );
}
