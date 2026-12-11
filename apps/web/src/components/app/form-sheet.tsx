'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

/**
 * Panneau latéral d'un formulaire (charte : fiches et saisies dans un `Sheet`). Le bouton
 * principal envoie le formulaire `formId` ; « Annuler » ferme le panneau.
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  formId,
  submitLabel,
  submitting,
  error,
  children,
  extraActions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  formId: string;
  submitLabel: string;
  submitting: boolean;
  error?: string | null;
  children: ReactNode;
  extraActions?: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader className="border-b p-6">
          <SheetTitle className="font-serif text-[28px] leading-9 font-normal">{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        <SheetFooter className="flex-col gap-3 border-t p-6">
          {error ? (
            <p
              role="alert"
              className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
            >
              {error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row">{extraActions}</div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Annuler
              </Button>
              <Button type="submit" form={formId} disabled={submitting}>
                {submitting ? 'Enregistrement…' : submitLabel}
              </Button>
            </div>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
