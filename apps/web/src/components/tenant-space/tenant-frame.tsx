'use client';

import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { initials } from '@/lib/candidate';
import { hasPortal } from '@/lib/portal';
import { useTenantLeases } from '@/lib/queries';
import { useMe, useSignOut } from '@/lib/session';
import { cn } from 'cn';

/**
 * En-tête de l'espace locataire (maquettes « Web / E / 07 à 10 ») ; avec un bail actif, les
 * onglets du portail (« Mobile / Navigation / 01 à 04 »).
 */
export function TenantFrame({ children }: { children: ReactNode }) {
  const me = useMe();
  const signOut = useSignOut();
  const pathname = usePathname();
  const portal = hasPortal(useTenantLeases().data);
  const user = me.data;
  return (
    <div className="flex min-h-screen flex-col gap-3 bg-background p-3">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] border bg-card px-5 py-3 lg:px-7">
        <Link href="/espace" className="font-serif text-[24px] leading-8">
          Loumybox
        </Link>
        <nav
          aria-label="Espace locataire"
          className="order-last flex w-full items-center justify-between gap-1 text-[13px] leading-5 sm:order-none sm:w-auto sm:justify-start"
        >
          {(portal
            ? [
                ['/espace', 'Mon box'],
                ['/espace/paiements', 'Paiements'],
                ['/espace/documents', 'Documents'],
                ['/espace/compte', 'Compte'],
              ]
            : [['/espace', 'Mon box']]
          ).map(([href, label]) => {
            const current =
              href === '/espace'
                ? !['/espace/paiements', '/espace/documents', '/espace/compte'].some((p) =>
                    pathname.startsWith(p),
                  )
                : pathname.startsWith(href!);
            return (
              <Link
                key={href}
                href={href!}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'rounded-full px-2.5 py-2 font-medium whitespace-nowrap sm:px-4',
                  current ? 'bg-secondary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full p-1 pr-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-[12px]">
                {initials(user.firstName, user.lastName)}
              </span>
              <span className="hidden sm:inline">
                {user.firstName} {user.lastName}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                {user.email}
              </DropdownMenuLabel>
              {user.companies.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/gestion">Espace de gestion</Link>
                  </DropdownMenuItem>
                </>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOut strokeWidth={1.5} aria-hidden />
                Se déconnecter
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <span className="size-10" />
        )}
      </header>
      <div className="flex-1">{children}</div>
    </div>
  );
}
