'use client';

import { ROLE_LABELS } from '@loumybox/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/app/page-header';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCompany } from '@/lib/session';

const SECTIONS = [
  { href: '/sites', title: 'Sites et box', text: 'Vos sites, leurs box et leur statut.' },
  { href: '/locataires', title: 'Locataires', text: 'Coordonnées, baux et documents.' },
  { href: '/demandes', title: 'Demandes', text: 'Les demandes de location à traiter.' },
  { href: '/paiements', title: 'Paiements', text: 'Loyers du mois, retards et quittances.' },
] as const;

/** Accueil de la société. Le tableau de bord (W6) prendra cette place. */
export default function CompanyHome() {
  const { me, company } = useCompany();
  return (
    <>
      <PageHeader
        title={`Bonjour ${me.firstName}`}
        description={`${company.name} · ${ROLE_LABELS[company.role]}`}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={`/gestion/${company.id}${s.href}`}
            className="group rounded-lg focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Card className="h-full transition-colors group-hover:border-primary/40">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-[17px] font-semibold">
                  {s.title}
                  <ArrowRight className="size-4 text-primary" strokeWidth={1.5} aria-hidden />
                </CardTitle>
                <CardDescription>{s.text}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
