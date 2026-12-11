'use client';

import type { MeCompany } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { ME_KEY, rememberCompany, SessionWatcher, useMe } from '@/lib/session';

const ROLE_TEXT = { OWNER: 'propriétaire', MANAGER: 'gestionnaire', PARTNER: 'associé' } as const;

/**
 * Lien reçu par email (« … vous invite sur Loumybox ») : connecté avec l'adresse invitée, on
 * accepte et la société s'ouvre. Sans session, le middleware envoie d'abord vers la connexion
 * (ou la création de compte), qui ramène ici.
 */
export default function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();

  /** Se déconnecter puis revenir ici avec l'adresse invitée. */
  async function switchAccount() {
    await fetch('/api/session/logout', { method: 'POST', headers: { 'x-loumybox': '1' } }).catch(
      () => undefined,
    );
    queryClient.clear();
    window.location.assign(`/connexion?suite=${encodeURIComponent(`/invitations/${token}`)}`);
  }

  const accept = useMutation({
    mutationFn: () =>
      api<Omit<MeCompany, 'onboardedAt'>>(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
      }),
    onSuccess: async (company) => {
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      rememberCompany(company.id);
      toast.success(`Vous avez rejoint ${company.name} comme ${ROLE_TEXT[company.role]}.`);
      router.replace(`/gestion/${company.id}`);
    },
  });

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 md:px-8">
      <SessionWatcher />
      <div className="flex w-full max-w-[460px] flex-col gap-8">
        <div className="flex flex-col gap-2">
          <p className="font-serif text-[22px] leading-7 text-primary">Loumybox</p>
          <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
            Rejoindre une société
          </h1>
          <p className="text-muted-foreground">
            {me.data
              ? `Vous êtes connecté avec ${me.data.email}. Acceptez l’invitation reçue par email pour suivre les box et les loyers de la société.`
              : 'Acceptez l’invitation reçue par email pour suivre les box et les loyers de la société.'}
          </p>
        </div>
        {accept.isError ? (
          <p
            role="alert"
            className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
          >
            {accept.error.message}
          </p>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
          <Button
            disabled={!me.data || accept.isPending || accept.isSuccess}
            onClick={() => accept.mutate()}
          >
            {accept.isPending ? 'Un instant…' : 'Accepter l’invitation'}
          </Button>
          <Button variant="outline" onClick={() => void switchAccount()}>
            Changer de compte
          </Button>
        </div>
      </div>
    </main>
  );
}
