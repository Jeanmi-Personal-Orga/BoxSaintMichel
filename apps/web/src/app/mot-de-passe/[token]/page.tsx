import type { Metadata } from 'next';
import { AuthPage } from '@/components/app/auth-page';
import { ResetForm } from './reset-form';

export const metadata: Metadata = { title: 'Nouveau mot de passe', referrer: 'no-referrer' };

/** Lien reçu par email (« Changer votre mot de passe Loumybox »). */
export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthPage
      title="Nouveau mot de passe"
      description="Choisissez votre nouveau mot de passe. Vous serez déconnecté de vos autres appareils."
    >
      <ResetForm token={token} />
    </AuthPage>
  );
}
