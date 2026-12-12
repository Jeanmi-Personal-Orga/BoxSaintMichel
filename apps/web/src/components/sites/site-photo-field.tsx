'use client';

import type { Site } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, fileUrl } from '@/lib/api';
import { keys } from '@/lib/queries';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Photo du site (W19), en tête de sa page publique. Envoyée dès qu'elle est choisie : l'API la
 * réduit et retire ses métadonnées (position GPS comprise).
 */
export function SitePhotoField({ companyId, site }: { companyId: string; site: Site }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.site(companyId, site.id) }),
      queryClient.invalidateQueries({ queryKey: keys.sites(companyId) }),
    ]);
  const upload = useMutation({
    mutationFn: (file: File) =>
      api<Site>(`/companies/${companyId}/sites/${site.id}/photo`, { method: 'PUT', body: file }),
    onSuccess: async () => {
      await refresh();
      toast.success('Photo du site enregistrée.');
    },
    onError: (e) => setError(e.message),
  });
  const remove = useMutation({
    mutationFn: () => api(`/companies/${companyId}/sites/${site.id}/photo`, { method: 'DELETE' }),
    onSuccess: async () => {
      await refresh();
      toast.success('Photo du site retirée.');
    },
    onError: (e) => setError(e.message),
  });
  const busy = upload.isPending || remove.isPending;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] leading-5 font-medium">Photo du site</span>
      <div className="relative flex aspect-[970/290] min-h-[120px] items-center justify-center overflow-hidden rounded-md border bg-secondary">
        {site.photoKey ? (
          // eslint-disable-next-line @next/next/no-img-element -- image servie par l'API, déjà réduite
          <img
            src={fileUrl(
              `/companies/${companyId}/sites/${site.id}/photo?v=${site.photoKey.slice(-12)}`,
            )}
            alt={`Photo actuelle du site ${site.name}`}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <span className="px-4 text-center text-[13px] text-muted-foreground">
            Pas encore de photo. Une vue de l’entrée ou des allées, en lumière du jour.
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild disabled={busy}>
          <label htmlFor={id} className="cursor-pointer">
            <ImagePlus aria-hidden strokeWidth={1.5} />
            {upload.isPending ? 'Envoi…' : site.photoKey ? 'Changer la photo' : 'Choisir une photo'}
          </label>
        </Button>
        {site.photoKey ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            disabled={busy}
            onClick={() => {
              setError(null);
              remove.mutate();
            }}
          >
            <Trash2 aria-hidden strokeWidth={1.5} />
            Retirer
          </Button>
        ) : null}
      </div>
      <input
        id={id}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        className="sr-only"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          setError(null);
          if (!file) return;
          if (!PHOTO_TYPES.includes(file.type)) {
            return setError('Choisissez une photo (JPEG, PNG ou WebP).');
          }
          if (file.size > MAX_BYTES) return setError('Cette photo dépasse 10 Mo.');
          upload.mutate(file);
        }}
      />
      {error ? (
        <p role="alert" className="text-[13px] leading-5 text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-[12px] leading-4 text-muted-foreground">
          En tête de la page publique. JPEG, PNG ou WebP, 10 Mo au plus. Format paysage conseillé.
        </p>
      )}
    </div>
  );
}
