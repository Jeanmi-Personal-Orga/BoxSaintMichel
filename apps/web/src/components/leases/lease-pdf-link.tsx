import { FileText } from 'lucide-react';
import { fileUrl } from '@/lib/api';
import { cn } from 'cn';

/**
 * « Télécharger le bail en PDF » (maquette « Web / E / 09 »). Le PDF est produit par l'API
 * d'après le bail tel qu'il est enregistré : `path` est la route de l'API, côté propriétaire
 * ou côté locataire.
 */
export function LeasePdfLink({ path, className }: { path: string; className?: string }) {
  return (
    <a
      href={fileUrl(path)}
      download
      className={cn(
        'flex w-fit items-center gap-2 text-[13px] font-semibold text-primary hover:underline',
        className,
      )}
    >
      <FileText className="size-4" strokeWidth={1.5} aria-hidden />
      Télécharger le bail en PDF
    </a>
  );
}
