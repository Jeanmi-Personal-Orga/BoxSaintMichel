'use client';

import type { EmailConfirmResult } from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';
import { ME_KEY } from '@/lib/session';

export function ConfirmEmail({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EmailConfirmResult | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch('/api/session/email/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify({ token }),
      });
      const body = (await res.json().catch(() => null)) as
        (EmailConfirmResult & { error?: { message?: string } }) | null;
      if (res.ok && body) {
        setResult(body);
        await queryClient.invalidateQueries({ queryKey: ME_KEY });
      } else {
        setError(res.status < 500 && body?.error?.message ? body.error.message : SERVER_MESSAGE);
      }
    } catch {
      setError(NETWORK_MESSAGE);
    } finally {
      setPending(false);
    }
  }

  if (result?.reverted) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-md border bg-card px-4 py-3">
          Votre adresse <strong>{result.email}</strong> est remise, et tous les appareils sont
          déconnectés. Choisissez maintenant un nouveau mot de passe : le lien arrivera à cette
          adresse.
        </p>
        <Button asChild className="w-full">
          <Link href="/mot-de-passe-oublie">Choisir un nouveau mot de passe</Link>
        </Button>
      </div>
    );
  }
  if (result) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-md border bg-card px-4 py-3">
          C’est fait : votre compte utilise maintenant <strong>{result.email}</strong>. C’est avec
          elle que vous vous connecterez désormais, avec votre mot de passe habituel.
        </p>
        <Button asChild className="w-full">
          <Link href="/connexion">Aller à mon espace</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Button className="w-full" disabled={pending} onClick={() => void confirm()}>
        {pending ? 'Confirmation…' : 'Confirmer'}
      </Button>
    </div>
  );
}
