import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Créer un compte' };

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 md:px-8">
      <div className="flex w-full max-w-[420px] flex-col gap-8">
        <div className="flex flex-col gap-2">
          <p className="font-serif text-[22px] leading-7 text-primary">Loumybox</p>
          <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
            Créer un compte
          </h1>
          <p className="text-muted-foreground">
            Vos box en ligne, en quatre étapes. Sans rendez-vous ni formation.
          </p>
        </div>
        <Suspense>
          <RegisterForm />
        </Suspense>
        <p className="text-muted-foreground">
          Déjà un compte ?{' '}
          <Link href="/connexion" className="font-semibold text-primary hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    </main>
  );
}
