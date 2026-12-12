import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { Suspense } from 'react';
import { PublicFrame } from '@/components/public/public-frame';
import { SiteHighlights } from '@/components/public/site-highlights';
import { VisitDialog } from '@/components/public/visit-dialog';
import { UnitPicker } from '@/components/public/unit-picker';
import { fileUrl } from '@/lib/api';
import { areaTitle, modeTexts, priceRange, siteHighlights } from '@/lib/public-site';
import { loadPublicSite } from '@/server/public-site';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadPublicSite((await params).slug);
  if (!data) return { title: 'Site introuvable' };
  return {
    title: `${data.site.name} · box à louer`,
    description:
      `${areaTitle(data.units)} à ${data.site.address}. ${priceRange(data.units) ?? ''}`.trim(),
  };
}

/** Page publique d'un site publié (maquette « Web / E / 01 – Page publique »). */
export default async function PublicSitePage({ params }: Props) {
  const { slug } = await params;
  const data = await loadPublicSite(slug);
  if (!data) notFound();
  const { site, units } = data;
  const texts = modeTexts(site.rentalMode, site.companyName);
  const prices = priceRange(units);

  return (
    <PublicFrame siteName={site.name} slug={site.publicSlug} companyName={site.companyName}>
      <main className="mx-auto flex max-w-[970px] flex-col gap-10 px-2 py-10 lg:gap-14 lg:py-12">
        <section className="flex flex-col items-center gap-3 text-center">
          <p className="text-[12px] leading-4 font-medium tracking-[0.06em] text-muted-foreground uppercase">
            {site.address} · {texts.badge}
          </p>
          <h1 className="max-w-[620px] font-serif text-[32px] leading-10 lg:text-[40px] lg:leading-[48px]">
            {areaTitle(units)}, réservés en ligne.
          </h1>
          {prices ? <p className="text-muted-foreground">{prices}</p> : null}
          {site.visits ? (
            <Suspense fallback={null}>
              <VisitDialog site={site} units={units} />
            </Suspense>
          ) : null}
        </section>

        <section aria-label="Le site en photo" className="flex flex-col gap-6">
          {site.photoUrl ? (
            <div className="relative aspect-[970/290] min-h-[200px] overflow-hidden rounded-card bg-secondary">
              <Image
                src={fileUrl(site.photoUrl)}
                alt={`Le site ${site.name}`}
                fill
                unoptimized
                priority
                sizes="(min-width: 1024px) 970px, 100vw"
                className="object-cover"
              />
            </div>
          ) : null}
          <SiteHighlights highlights={siteHighlights(site)} />
        </section>

        <section id="box" className="flex scroll-mt-6 flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-serif text-[28px] leading-9">Choisissez votre box</h2>
            <p className="text-muted-foreground">
              Voici les box libres. Sélectionnez-en un pour faire votre demande.
            </p>
          </div>
          <UnitPicker site={site} units={units} />
        </section>

        <section id="acces" className="flex scroll-mt-6 flex-col gap-3">
          <h2 className="font-serif text-[28px] leading-9">Accès</h2>
          <div className="flex flex-col gap-2 rounded-card border bg-card p-5 lg:p-6">
            <p className="font-medium">{site.address}</p>
            {site.description ? (
              <p className="whitespace-pre-line text-muted-foreground">{site.description}</p>
            ) : null}
            <p className="text-[13px] text-muted-foreground">
              Site géré par {site.companyName}. Vous recevez votre code d’accès une fois le bail
              signé et le premier paiement reçu.
            </p>
          </div>
        </section>
      </main>
    </PublicFrame>
  );
}
