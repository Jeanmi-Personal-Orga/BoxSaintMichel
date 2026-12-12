import type { Metadata } from 'next';
import { AuthPage } from '@/components/app/auth-page';
import { ConfirmEmail } from './confirm-email';

export const metadata: Metadata = { title: 'Adresse email', referrer: 'no-referrer' };

/**
 * Lien reçu par email (W20) : « Confirmez votre nouvelle adresse email », ou, à l'ancienne
 * adresse, « Remettre mon ancienne adresse ». Rien ne se passe avant le clic : les logiciels qui
 * ouvrent les liens des emails pour les vérifier ne consomment pas le lien.
 */
export default async function ConfirmEmailPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthPage
      title="Adresse email"
      description="Ce lien change l’adresse email de votre compte Loumybox. Votre mot de passe ne change pas."
    >
      <ConfirmEmail token={token} />
    </AuthPage>
  );
}
