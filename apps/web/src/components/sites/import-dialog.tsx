'use client';

import type { UnitImportResult } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { importContentType, importSummary } from '@/lib/import-file';

/** Import Excel ou CSV : lignes valides créées, les autres listées avec leur raison. */
export function ImportDialog({
  companyId,
  siteId,
  open,
  onOpenChange,
}: {
  companyId: string;
  siteId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputId = useId();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UnitImportResult | null>(null);

  const send = useMutation({
    mutationFn: (f: File) =>
      api<UnitImportResult>(`/companies/${companyId}/sites/${siteId}/units/import`, {
        method: 'POST',
        body: new Blob([f], { type: importContentType(f.name)! }),
      }),
    onSuccess: async (r) => {
      setResult(r);
      if (r.created.length > 0) {
        await queryClient.invalidateQueries({ queryKey: ['companies', companyId, 'sites'] });
      }
      if (r.errors.length === 0) {
        toast.success(importSummary(r.created.length, 0));
        close(false);
      }
    },
    onError: (e) => setError(e.message),
  });

  function close(next: boolean) {
    if (!next) {
      setFile(null);
      setError(null);
      setResult(null);
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-serif text-[28px] leading-9 font-normal">
            Importer des box
          </DialogTitle>
          <DialogDescription>
            Fichier Excel (.xlsx) ou CSV : une ligne par box, avec les colonnes Référence et Loyer
            (€), et si vous le souhaitez Surface (m²), Dépôt (€), Position X et Position Y.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="flex flex-col gap-3">
            <p className="font-medium">
              {importSummary(result.created.length, result.errors.length)}
            </p>
            <p className="text-muted-foreground">
              Corrigez ces lignes dans votre fichier, puis importez-le à nouveau : les box déjà
              créés seront signalés sans être dupliqués.
            </p>
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
              {result.errors.map((e) => (
                <li key={`${e.line}-${e.message}`} className="flex gap-3 px-4 py-2 text-[13px]">
                  <span className="tabular w-16 shrink-0 text-muted-foreground">
                    Ligne {e.line}
                  </span>
                  <span>
                    {e.reference ? <span className="font-medium">{e.reference} : </span> : null}
                    {e.message}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <form
            id={inputId + '-form'}
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              if (!file) return setError('Choisissez un fichier Excel ou CSV.');
              if (!importContentType(file.name)) {
                return setError(
                  'Ce fichier n’est ni un Excel (.xlsx) ni un CSV. Enregistrez-le dans l’un de ces formats.',
                );
              }
              send.mutate(file);
            }}
          >
            <label
              htmlFor={inputId}
              className="flex cursor-pointer flex-col items-start gap-2 rounded-md border border-dashed p-6 hover:border-primary/60"
            >
              <FileSpreadsheet className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
              <span className="font-medium">{file ? file.name : 'Choisir un fichier'}</span>
              <span className="text-[13px] text-muted-foreground">
                2 Mo et 1 000 lignes au plus.
              </span>
            </label>
            <input
              id={inputId}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(event) => {
                setError(null);
                setFile(event.target.files?.[0] ?? null);
              }}
            />
            {error ? (
              <p
                role="alert"
                className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
              >
                {error}
              </p>
            ) : null}
          </form>
        )}

        <DialogFooter>
          {result ? (
            <Button onClick={() => close(false)}>Fermer</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => close(false)}>
                Annuler
              </Button>
              <Button type="submit" form={inputId + '-form'} disabled={send.isPending}>
                {send.isPending ? 'Import en cours…' : 'Importer le fichier'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
