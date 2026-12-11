import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm, RegisterLink } from './login-form';

export const metadata: Metadata = { title: 'Connexion' };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 md:px-8">
      <div className="flex w-full max-w-[420px] flex-col gap-8">
        <div className="flex flex-col gap-2">
          <p className="font-serif text-[22px] leading-7 text-primary">Loumybox</p>
          <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
            Connexion
          </h1>
          <p className="text-muted-foreground">Retrouvez vos sites, vos box et vos loyers.</p>
        </div>
        <Suspense>
          <LoginForm />
        </Suspense>
        <Suspense>
          <RegisterLink />
        </Suspense>
      </div>
    </main>
  );
}
