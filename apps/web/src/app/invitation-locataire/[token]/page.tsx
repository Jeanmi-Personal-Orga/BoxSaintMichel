'use client';

import type { Me, TenantInvitationView } from '@loumybox/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { keys } from '@/lib/queries';
import { ME_KEY } from '@/lib/session';

/**
 * Lien reçu par email (« [Société] vous invite sur Loumybox ») : la page se lit sans compte.
 * Connecté avec l'adresse invitée, on accepte et l'espace locataire s'ouvre ; sinon, on crée
 * son accès (ou on se connecte), puis on revient ici.
 */
export default function TenantInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const here = `/invitation-locataire/${token}`;
  const view = useQuery({
    queryKey: ['tenant-invitation', token],
    queryFn: ({ signal }) =>
      api<TenantInvitationView>(`/tenant-invitations/${encodeURIComponent(token)}`, { signal }),
    retry: false,
  });
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: ({ signal }) => api<Me>('/me', { signal }),
    retry: false,
    // Au retour de la création de compte, la session est neuve : ne pas garder l'échec d'avant.
    refetchOnMount: 'always',
  });
  const accept = useMutation({
    mutationFn: () =>
      api<{ companyName: string }>(`/tenant-invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
      }),
    onSuccess: async ({ companyName }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
        queryClient.invalidateQueries({ queryKey: keys.tenantLeases }),
      ]);
      toast.success(`Votre espace locataire chez ${companyName} est prêt.`);
      router.replace('/espace');
    },
  });

  async function switchAccount() {
    await fetch('/api/session/logout', { method: 'POST', headers: { 'x-loumybox': '1' } }).catch(
      () => undefined,
    );
    queryClient.clear();
    window.location.assign(`/connexion?suite=${encodeURIComponent(here)}`);
  }

  const invitation = view.data;
  const user = me.isSuccess ? me.data : null;
  const units = invitation?.units ?? [];

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 md:px-8">
      <div className="flex w-full max-w-[480px] flex-col gap-8">
        <p className="font-serif text-[22px] leading-7 text-primary">Loumybox</p>
        {view.isError ? (
          <ErrorState error={view.error} />
        ) : !invitation || me.isPending ? (
          <LoadingBlock lines={4} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
                Bonjour {invitation.firstName}
              </h1>
              <p className="text-muted-foreground">
                {invitation.companyName} vous invite à votre espace locataire
                {units.length === 1
                  ? ` pour le box ${units[0]}`
                  : units.length > 1
                    ? ` pour les box ${units.join(', ')}`
                    : ''}{' '}
                : votre bail, votre code d’accès, vos paiements et vos quittances, au même endroit.
              </p>
            </div>
            {accept.isError ? <FormAlert>{accept.error.message}</FormAlert> : null}
            {user ? (
              user.email === invitation.email ? (
                <Button
                  disabled={accept.isPending || accept.isSuccess}
                  onClick={() => accept.mutate()}
                >
                  {accept.isPending ? 'Un instant…' : 'Ouvrir mon espace locataire'}
                </Button>
              ) : (
                <div className="flex flex-col gap-4">
                  <FormAlert>
                    Vous êtes connecté avec {user.email}. L’invitation a été envoyée à{' '}
                    {invitation.email} : connectez-vous avec cette adresse.
                  </FormAlert>
                  <Button variant="outline" onClick={() => void switchAccount()}>
                    Changer de compte
                  </Button>
                </div>
              )
            ) : invitation.accountExists ? (
              <div className="flex flex-col gap-3">
                <p className="text-[13px] leading-5 text-muted-foreground">
                  Un compte existe déjà avec {invitation.email}.
                </p>
                <Button asChild>
                  <Link href={`/connexion?suite=${encodeURIComponent(here)}`}>Se connecter</Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <Button asChild>
                  <Link
                    href={`/inscription?suite=${encodeURIComponent(here)}&email=${encodeURIComponent(invitation.email)}`}
                  >
                    Créer mon accès
                  </Link>
                </Button>
                <p className="text-[13px] leading-5 text-muted-foreground">
                  Avec l’adresse {invitation.email}.{' '}
                  <Link
                    href={`/connexion?suite=${encodeURIComponent(here)}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    J’ai déjà un compte
                  </Link>
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
