import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicFrame } from '@/components/public/public-frame';
import { RequestFlow } from '@/components/public/request-flow';
import { Button } from '@/components/ui/button';
import { loadPublicSite } from '@/server/public-site';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ box?: string; etape?: string }>;
};

export const metadata: Metadata = { title: 'Demande de box' };

/** Tunnel de demande d'un box (`?box=<id>&etape=1..3`). */
export default async function RequestPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { box, etape } = await searchParams;
  const data = await loadPublicSite(slug);
  if (!data) notFound();
  const { site, units } = data;
  const unit = units.find((u) => u.id === box);

  return (
    <PublicFrame siteName={site.name} slug={site.publicSlug} companyName={site.companyName}>
      {unit ? (
        <RequestFlow site={site} unit={unit} step={Number(etape) || 1} />
      ) : (
        <main className="mx-auto flex max-w-[460px] flex-col gap-4 px-2 py-16">
          <h1 className="font-serif text-[32px] leading-10">Ce box n’est plus disponible</h1>
          <p className="text-muted-foreground">
            Il vient d’être réservé, ou l’adresse est incomplète. Choisissez un autre box libre.
          </p>
          <Button asChild className="self-start">
            <Link href={`/sites/${site.publicSlug}#box`}>Voir les box libres</Link>
          </Button>
        </main>
      )}
    </PublicFrame>
  );
}
