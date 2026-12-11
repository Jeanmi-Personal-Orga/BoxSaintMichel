import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** En-tête et pied des pages publiques d'un site (maquette « Web / E / 01 »). */
export function PublicFrame({
  siteName,
  slug,
  companyName,
  children,
}: {
  siteName: string;
  slug: string;
  companyName: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col gap-3 bg-background p-3">
      <header className="flex items-center justify-between gap-4 rounded-[20px] border bg-card px-5 py-4 lg:px-24">
        <Link href={`/sites/${slug}`} className="flex items-baseline gap-2">
          <span className="font-serif text-[22px] leading-7 lg:text-[28px] lg:leading-9">
            {siteName}
          </span>
          <span className="hidden text-[12px] leading-4 text-muted-foreground sm:inline">
            par Loumybox
          </span>
        </Link>
        <nav className="flex items-center gap-6 text-[13px] leading-5 font-medium">
          <Link href={`/sites/${slug}#box`} className="hidden hover:text-primary md:inline">
            Les box
          </Link>
          <Link href={`/sites/${slug}#acces`} className="hidden hover:text-primary md:inline">
            Accès
          </Link>
          <Button variant="outline" asChild>
            <Link href="/connexion">Espace locataire</Link>
          </Button>
        </nav>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="flex flex-col justify-between gap-2 rounded-[20px] bg-sand-soft px-5 py-6 text-[12px] leading-4 text-muted-foreground sm:flex-row lg:px-24">
        <span>
          {siteName} · géré par {companyName}
        </span>
        <span>Propulsé par Loumybox</span>
      </footer>
    </div>
  );
}
