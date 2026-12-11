import type { Metadata } from 'next';
import { AuthPage } from '@/components/app/auth-page';
import { ForgotForm } from './forgot-form';

export const metadata: Metadata = { title: 'Mot de passe oublié' };

export default function ForgotPage() {
  return (
    <AuthPage
      title="Mot de passe oublié"
      description="Indiquez l’adresse de votre compte : nous vous envoyons un lien pour en choisir un nouveau."
    >
      <ForgotForm />
    </AuthPage>
  );
}
