import { MapPin } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { loadPublishedSites, publicOrigin } from '@/server/public-site';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Loumybox · Location de box de stockage' },
  description: 'Louez un box de stockage près de chez vous, sans rendez-vous.',
  alternates: { canonical: `${publicOrigin()}/` },
};

/**
 * Accueil de loumybox.fr (W22). Servi seulement quand le site a ses deux domaines ; sur un seul
 * domaine, « / » mène à la connexion. La recherche par adresse arrive avec W25 (maquette V/01) ;
 * en attendant, la liste des sites publiés.
 */
export default async function HomePage() {
  const sites = await loadPublishedSites().catch(() => []);
  const ownerLogin = process.env.APP_ORIGIN ? `${process.env.APP_ORIGIN}/connexion` : '/connexion';
  return (
    <div className="flex min-h-screen flex-col gap-3 bg-background p-3">
      <header className="flex items-center justify-between gap-4 rounded-[20px] border bg-card px-5 py-4 lg:px-24">
        <Link href="/" className="font-serif text-[22px] leading-7 lg:text-[28px] lg:leading-9">
          Loumybox
        </Link>
        <nav className="flex items-center gap-6 text-[13px] leading-5 font-medium">
          <a href={ownerLogin} className="hidden hover:text-primary sm:inline">
            Vous êtes propriétaire ?
          </a>
          <Button variant="outline" asChild>
            <Link href="/connexion">Espace locataire</Link>
          </Button>
        </nav>
      </header>
      <main className="flex flex-1 flex-col gap-10 rounded-[20px] bg-sand-soft px-5 py-12 lg:px-24 lg:py-20">
        <div className="flex max-w-[640px] flex-col gap-3">
          <h1 className="font-serif text-[32px] leading-[40px] lg:text-[48px] lg:leading-[56px]">
            Trouver un box près de chez vous
          </h1>
          <p className="text-muted-foreground">
            Des box de stockage à louer au mois, sans rendez-vous. Choisissez un site, puis un box
            libre.
          </p>
        </div>
        <section aria-labelledby="sites" className="flex flex-col gap-4">
          <h2 id="sites" className="font-serif text-[24px] leading-8">
            Nos sites
          </h2>
          {sites.length === 0 ? (
            <p className="text-muted-foreground">Aucun site n’est encore ouvert à la location.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sites.map((s) => (
                <li key={s.publicSlug}>
                  <Link
                    href={`/sites/${s.publicSlug}`}
                    className="flex h-full flex-col gap-1 rounded-[16px] border bg-card p-5 hover:border-primary"
                  >
                    <span className="font-semibold">{s.name}</span>
                    <span className="flex items-start gap-1.5 text-[13px] leading-5 text-muted-foreground">
                      <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                      {s.address}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <footer className="flex flex-col justify-between gap-2 rounded-[20px] bg-card px-5 py-6 text-[12px] leading-4 text-muted-foreground sm:flex-row lg:px-24">
        <span>Loumybox · location de box de stockage</span>
        <a href={ownerLogin} className="hover:text-primary">
          Espace propriétaire
        </a>
      </footer>
    </div>
  );
}
