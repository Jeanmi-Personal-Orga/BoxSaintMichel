import type { ReactNode } from 'react';

/** Cadre des pages de compte (connexion, création, mot de passe). */
export function AuthPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12 md:px-8">
      <div className="flex w-full max-w-[420px] flex-col gap-8">
        <div className="flex flex-col gap-2">
          <p className="font-serif text-[22px] leading-7 text-primary">Loumybox</p>
          <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
            {title}
          </h1>
          <p className="text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
