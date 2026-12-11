'use client';

import { ROLE_LABELS } from '@loumybox/shared';
import {
  Building2,
  ChevronsUpDown,
  CreditCard,
  FileText,
  Inbox,
  LayoutDashboard,
  LogOut,
  User,
  Users,
  Warehouse,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useCompany, useSignOut } from '@/lib/session';

const NAV = [
  { href: '', label: 'Accueil', icon: LayoutDashboard },
  { href: '/sites', label: 'Sites et box', icon: Warehouse },
  { href: '/locataires', label: 'Locataires', icon: Users },
  { href: '/demandes', label: 'Demandes', icon: Inbox },
  { href: '/paiements', label: 'Paiements', icon: CreditCard },
  { href: '/documents', label: 'Documents', icon: FileText },
] as const;

/** Sélecteur de société, toujours visible en haut du menu (charte graphique). */
function CompanySwitcher() {
  const { me, company } = useCompany();
  const router = useRouter();
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  // Même page dans l'autre société : /gestion/<id>/sites → /gestion/<autre>/sites.
  const section = pathname.split('/').slice(3, 4).join('/');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-secondary">
            <Building2 className="size-4" strokeWidth={1.5} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className="truncate font-medium">{company.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {ROLE_LABELS[company.role]}
            </span>
          </span>
          <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" aria-hidden />
          <span className="sr-only">Changer de société</span>
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side={isMobile ? 'bottom' : 'right'} className="min-w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground uppercase">
          Sociétés
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={company.id}
          onValueChange={(id) => {
            setOpenMobile(false);
            router.push(`/gestion/${id}${section ? `/${section}` : ''}`);
          }}
        >
          {me.companies.map((c) => (
            <DropdownMenuRadioItem
              key={c.id}
              value={c.id}
              className="flex flex-col items-start gap-0"
            >
              <span>{c.name}</span>
              <span className="text-xs text-muted-foreground">{ROLE_LABELS[c.role]}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu() {
  const { me, company } = useCompany();
  const signOut = useSignOut();
  const { isMobile } = useSidebar();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium">
            {(me.firstName[0] ?? '') + (me.lastName[0] ?? '')}
          </span>
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className="truncate font-medium">
              {me.firstName} {me.lastName}
            </span>
            <span className="truncate text-xs text-muted-foreground">{me.email}</span>
          </span>
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={isMobile ? 'top' : 'right'} className="min-w-56">
        <DropdownMenuItem asChild>
          <Link href={`/gestion/${company.id}/compte`}>
            <User strokeWidth={1.5} aria-hidden />
            Mon compte
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut strokeWidth={1.5} aria-hidden />
          Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Navigation() {
  const { company } = useCompany();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const base = `/gestion/${company.id}`;
  return (
    <SidebarMenu>
      {NAV.map(({ href, label, icon: Icon }) => {
        const url = `${base}${href}`;
        const active = href === '' ? pathname === base : pathname.startsWith(url);
        return (
          <SidebarMenuItem key={label}>
            <SidebarMenuButton asChild isActive={active} tooltip={label}>
              <Link
                href={url}
                onClick={() => setOpenMobile(false)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon strokeWidth={1.5} aria-hidden />
                <span>{label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

/**
 * Cadre de l'espace de gestion. Ordinateur : barre latérale complète ; tablette : réduite aux
 * icônes ; téléphone : menu qui s'ouvre depuis le bouton de l'en-tête (charte graphique).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { company } = useCompany();
  // Menu complet à partir de 1024 px, réduit aux icônes en dessous ; le bouton de l'en-tête
  // l'ouvre ou le ferme à la main jusqu'au prochain changement de largeur.
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    const apply = () => setOpen(wide.matches);
    apply();
    wide.addEventListener('change', apply);
    return () => wide.removeEventListener('change', apply);
  }, []);
  return (
    <SidebarProvider open={open} onOpenChange={setOpen}>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <CompanySwitcher />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <Navigation />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur md:px-8">
          <SidebarTrigger className="-ml-1" aria-label="Ouvrir ou fermer le menu" />
          <span className="truncate font-serif text-[20px] leading-7 text-primary md:hidden">
            {company.name}
          </span>
          <span className="hidden font-serif text-[20px] leading-7 text-primary md:inline">
            Loumybox
          </span>
        </header>
        <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-6 md:px-8 md:py-10">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
