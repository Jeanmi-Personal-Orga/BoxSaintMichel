'use client';

import { ROLE_LABELS } from '@loumybox/shared';
import {
  Building2,
  Building,
  ChevronDown,
  Folder,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Search,
  Settings,
  User,
  Users,
  Wallet,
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
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { sectionOf } from '@/lib/navigation';
import { parisMonth } from '@/lib/format';
import { useApplications, useDashboard, usePayments, useSites, useTenants } from '@/lib/queries';
import { ALL_COMPANIES, useAllCompanies, useCompany, useSignOut } from '@/lib/session';

type NavItem = { href: string; label: string; icon: LucideIcon; count?: number };

/** Compteurs du menu (maquettes) : chaque requête est déjà en cache pour les pages. */
function useNavCounts() {
  const { company } = useCompany();
  const sites = useSites(company.id);
  const tenants = useTenants(company.id);
  const applications = useApplications(company.id);
  const late = usePayments(company.id, { status: 'LATE', limit: '1' });
  const dashboard = useDashboard(company.id, parisMonth());
  const { me } = useCompany();
  return {
    companies: me.companies.length,
    todo: dashboard.data?.todo.length,
    units: sites.data?.reduce((sum, s) => sum + s.unitCounts.total, 0),
    applications: applications.data?.filter((a) => a.status === 'PENDING').length,
    late: late.data?.totals.count,
    tenants: tenants.data?.length,
  };
}

function useNavGroups(): { label?: string; items: NavItem[] }[] {
  const counts = useNavCounts();
  return [
    { items: [{ href: '', label: 'Tableau de bord', icon: LayoutDashboard, count: counts.todo }] },
    {
      label: 'Gestion',
      items: [
        { href: '/sites', label: 'Sites et box', icon: Warehouse, count: counts.units },
        { href: '/demandes', label: 'Demandes', icon: Inbox, count: counts.applications },
        { href: '/paiements', label: 'Paiements', icon: Wallet, count: counts.late },
      ],
    },
    {
      label: 'Dossiers',
      items: [
        { href: '/locataires', label: 'Locataires', icon: Users, count: counts.tenants },
        { href: '/documents', label: 'Documents et emails', icon: Folder },
      ],
    },
    {
      label: 'Administration',
      items: [{ href: '/societes', label: 'Sociétés', icon: Building, count: counts.companies }],
    },
  ];
}

/** Rubriques qui ont une vue « Toutes les sociétés » (W21) ; les autres restent par société. */
const ALL_SECTIONS: string[] = ['', '/paiements', '/societes'];

/** Sélecteur de société, toujours visible dans l'en-tête (maquettes). */
function CompanySwitcher() {
  const { me, company } = useCompany();
  const router = useRouter();
  const pathname = usePathname();
  // Même rubrique dans l'autre société : /gestion/<id>/box/<box> → /gestion/<autre>/sites.
  const section = sectionOf(pathname);
  const all = useAllCompanies();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-12 min-w-0 shrink items-center gap-3 rounded-full border bg-card pr-3.5 pl-4 text-left outline-none hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-primary/40">
        <Building2
          className="size-[18px] shrink-0 text-muted-foreground"
          strokeWidth={1.5}
          aria-hidden
        />
        <span className="flex min-w-0 flex-col">
          <span className="text-xs leading-4 text-muted-foreground">Société</span>
          <span className="truncate text-[13px] leading-5 font-semibold">
            {all ? 'Toutes les sociétés' : company.name}
          </span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          strokeWidth={1.5}
          aria-hidden
        />
        <span className="sr-only">Changer de société</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground uppercase">
          Sociétés
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={all ? 'ALL' : company.id}
          onValueChange={(id) =>
            router.push(
              id === 'ALL'
                ? `/gestion/${company.id}${ALL_SECTIONS.includes(section) ? section : ''}?${ALL_COMPANIES}`
                : `/gestion/${id}${section}`,
            )
          }
        >
          {me.companies.length > 1 ? (
            <DropdownMenuRadioItem value="ALL">Toutes les sociétés</DropdownMenuRadioItem>
          ) : null}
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

/** Recherche de l'en-tête : ouvre la liste des locataires filtrée. */
function HeaderSearch() {
  const { company } = useCompany();
  const router = useRouter();
  const [term, setTerm] = useState('');
  return (
    <form
      role="search"
      className="hidden h-11 w-[340px] items-center gap-2 rounded-full border bg-card pr-3 pl-4 focus-within:border-primary/40 focus-within:ring-[3px] focus-within:ring-ring/50 md:flex"
      onSubmit={(e) => {
        e.preventDefault();
        const q = term.trim();
        router.push(`/gestion/${company.id}/locataires${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      }}
    >
      <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="Rechercher un locataire"
        aria-label="Rechercher un locataire"
        className="min-w-0 flex-1 bg-transparent text-[13px] leading-5 font-medium outline-none placeholder:text-muted-foreground"
      />
    </form>
  );
}

function UserMenu() {
  const { me, company } = useCompany();
  const signOut = useSignOut();
  const { isMobile } = useSidebar();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          className="h-auto rounded-[14px] bg-background px-2.5 py-3 group-data-[collapsible=icon]:bg-transparent"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold">
            {(me.firstName[0] ?? '') + (me.lastName[0] ?? '')}
          </span>
          <span className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate text-[13px] leading-5 font-semibold">
              {me.firstName} {me.lastName}
            </span>
            <span className="truncate text-xs leading-4 text-muted-foreground">
              {ROLE_LABELS[company.role]}
            </span>
          </span>
          <Settings
            className="size-[18px] shrink-0 text-muted-foreground"
            strokeWidth={1.5}
            aria-hidden
          />
          <span className="sr-only">Compte et déconnexion</span>
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side={isMobile ? 'top' : 'right'} className="min-w-56">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {me.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/gestion/${company.id}/compte`}>
            <User strokeWidth={1.5} aria-hidden />
            Mon compte
          </Link>
        </DropdownMenuItem>
        {me.isTenant ? (
          <DropdownMenuItem asChild>
            <Link href="/espace">
              <KeyRound strokeWidth={1.5} aria-hidden />
              Mon espace locataire
            </Link>
          </DropdownMenuItem>
        ) : null}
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
  const groups = useNavGroups();
  const base = `/gestion/${company.id}`;
  const all = useAllCompanies();
  return groups.map((group, i) => (
    <SidebarGroup key={group.label ?? i} className="px-0 py-0">
      {group.label && (
        <SidebarGroupLabel className="h-auto pt-5 pb-2 pl-3 text-[11px] leading-4 font-medium tracking-[0.08em] text-muted-foreground uppercase">
          {group.label}
        </SidebarGroupLabel>
      )}
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {group.items.map(({ href, label, icon: Icon, count }) => {
            const active = sectionOf(pathname) === href;
            return (
              <SidebarMenuItem key={label}>
                <SidebarMenuButton
                  asChild
                  isActive={active}
                  tooltip={label}
                  className="h-10 gap-3 rounded-[10px] px-3 text-[13px] leading-5 font-medium text-muted-foreground data-[active=true]:font-semibold data-[active=true]:text-foreground [&>svg]:size-[18px]"
                >
                  <Link
                    href={`${base}${href}${all && ALL_SECTIONS.includes(href) ? `?${ALL_COMPANIES}` : ''}`}
                    onClick={() => setOpenMobile(false)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon strokeWidth={1.5} aria-hidden />
                    <span className="flex-1">{label}</span>
                    {count !== undefined && count > 0 && (
                      <span className="rounded-full bg-background px-2 py-0.5 text-[11px] leading-4 font-semibold text-muted-foreground tabular">
                        {count}
                      </span>
                    )}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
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
      <Sidebar collapsible="icon" variant="floating">
        <SidebarHeader className="px-4 pt-7 pb-5 group-data-[collapsible=icon]:px-2">
          <Link
            href={`/gestion/${company.id}`}
            className="flex flex-col gap-0.5 pl-3 group-data-[collapsible=icon]:hidden"
          >
            <span className="font-serif text-[28px] leading-9">Loumybox</span>
            <span className="text-xs leading-4 text-muted-foreground">Espace propriétaire</span>
          </Link>
        </SidebarHeader>
        <SidebarContent className="gap-0 px-4 group-data-[collapsible=icon]:px-2">
          <Navigation />
        </SidebarContent>
        <SidebarFooter className="p-4 group-data-[collapsible=icon]:p-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-10 flex items-center gap-3 bg-background/95 px-4 pt-5 pb-3 backdrop-blur md:px-10">
          <SidebarTrigger className="-ml-1 lg:hidden" aria-label="Ouvrir ou fermer le menu" />
          <CompanySwitcher />
          <div className="ml-auto">
            <HeaderSearch />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-[1184px] flex-col gap-8 px-4 py-6 md:px-10 md:pt-8 md:pb-12">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
