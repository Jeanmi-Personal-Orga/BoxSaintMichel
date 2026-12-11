'use client';

import { RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SERVER_MESSAGE } from '@/lib/api';

/** Écran vide : ce qui manque, puis quoi faire (charte éditoriale, principe 7). */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card border border-dashed bg-card p-6 md:p-10">
      <p className="font-medium">{title}</p>
      {description ? <p className="max-w-md text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}

/** Erreur de chargement, avec le message de l'API ou celui de la charte, et un bouton pour réessayer. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error && error.message ? error.message : SERVER_MESSAGE;
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-card border bg-card p-6 md:flex-row md:items-center md:justify-between"
    >
      <p>{message}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry}>
          <RotateCw aria-hidden />
          Réessayer
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Chargement">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}
