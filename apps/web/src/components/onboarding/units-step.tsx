'use client';

import type { Onboarding, UnitImportPreview, UnitImportResult } from '@loumybox/shared';
import { useMutation } from '@tanstack/react-query';
import { FileText, Plus } from 'lucide-react';
import { type DragEvent, useId, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge, UNIT_STATUS } from '@/components/app/status-badge';
import { UnitFormSheet } from '@/components/sites/unit-form';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatCents } from '@/lib/format';
import { importContentType, importSummary } from '@/lib/import-file';
import { importLabel, previewSummary } from '@/lib/onboarding';
import { useUnits } from '@/lib/queries';
import { cn } from 'cn';
import { FormAlert, StepActions, StepHeading } from './step-parts';

/** Lignes montrées dans l'aperçu ; les autres sont comptées (« et 9 autres box »). */
const PREVIEW_ROWS = 4;

const area = (m2: number | null) => (m2 === null ? '—' : `${String(m2).replace('.', ',')} m²`);

/**
 * Étape 3 : les box du premier site. Le fichier Excel ou CSV est lu une première fois sans
 * rien créer (aperçu), puis importé ; ou les box sont saisis un par un.
 */
export function UnitsStep({
  state,
  onBack,
  onDone,
}: {
  state: Onboarding;
  onBack: () => void;
  onDone: () => void;
}) {
  const site = state.site!;
  const companyId = state.company.id;
  const inputId = useId();
  const [mode, setMode] = useState<'import' | 'manual'>('import');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<UnitImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [adding, setAdding] = useState(false);
  const units = useUnits(companyId, site.id);
  const importUrl = `/companies/${companyId}/sites/${site.id}/units/import`;

  const read = useMutation({
    mutationFn: (f: File) =>
      api<UnitImportPreview>(`${importUrl}?dryRun=1`, {
        method: 'POST',
        body: new Blob([f], { type: importContentType(f.name)! }),
      }),
    onSuccess: setPreview,
    onError: (e) => setError(e.message),
  });

  const send = useMutation({
    mutationFn: (f: File) =>
      api<UnitImportResult>(importUrl, {
        method: 'POST',
        body: new Blob([f], { type: importContentType(f.name)! }),
      }),
    onSuccess: (r) => {
      toast.success(importSummary(r.created.length, r.errors.length));
      onDone();
    },
    onError: (e) => setError(e.message),
  });

  function choose(f: File | null | undefined) {
    setError(null);
    setPreview(null);
    setFile(f ?? null);
    if (!f) return;
    if (!importContentType(f.name)) {
      setError(
        'Ce fichier n’est ni un Excel (.xlsx) ni un CSV. Enregistrez-le dans l’un de ces formats.',
      );
      return;
    }
    read.mutate(f);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  }

  const existing = state.unitCount;
  const toImport = preview?.units.length ?? 0;

  const fileInput = (
    <input
      id={inputId}
      type="file"
      accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      className="sr-only"
      onChange={(event) => {
        choose(event.target.files?.[0]);
        event.target.value = '';
      }}
    />
  );

  if (mode === 'manual') {
    const list = units.data ?? [];
    return (
      <div className="flex flex-col gap-6">
        <StepHeading title="Ajoutez vos box">
          Référence, surface et loyer de chaque box. Vous pourrez placer les box sur le plan du site
          ensuite.
        </StepHeading>
        <div className="flex flex-col rounded-card border bg-card px-4 py-2 sm:px-6">
          {list.length === 0 ? (
            <p className="py-4 text-muted-foreground">Aucun box pour l’instant.</p>
          ) : (
            <ul>
              {list.map((u) => (
                <li
                  key={u.id}
                  className="flex items-center gap-4 border-b py-3 text-[15px] leading-6 last:border-b-0"
                >
                  <span className="w-20 font-semibold">{u.reference}</span>
                  <span className="w-20">{area(u.areaM2)}</span>
                  <span className="flex-1">{formatCents(u.monthlyRentCents)}</span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="link" className="self-start px-0" onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Ajouter un box
          </Button>
        </div>
        <StepActions
          start={
            <>
              <Button variant="outline" onClick={onBack}>
                Retour
              </Button>
              <Button variant="link" className="px-0" onClick={() => setMode('import')}>
                Importer un fichier Excel
              </Button>
            </>
          }
          end={
            <Button disabled={list.length === 0} onClick={onDone}>
              Continuer
            </Button>
          }
        />
        <UnitFormSheet
          companyId={companyId}
          siteId={site.id}
          open={adding}
          onOpenChange={setAdding}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <StepHeading title="Ajoutez vos box">
        Déposez votre fichier Excel actuel : nous reconnaissons les colonnes, vous vérifiez, et vos
        box sont en ligne.
      </StepHeading>

      {existing > 0 ? (
        <p className="rounded-md border bg-card px-4 py-3">
          {existing} box déjà sur « {site.name} ». Un nouveau fichier les signale sans les
          dupliquer.
        </p>
      ) : null}

      {fileInput}
      {file && !error ? (
        <div className="flex items-center gap-3 rounded-card border border-dashed bg-card px-5 py-4">
          <FileText className="size-6 shrink-0" strokeWidth={1.5} aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate text-[15px] leading-6 font-semibold">{file.name}</p>
            <p className="text-[12px] leading-4 text-muted-foreground">
              {preview ? previewSummary(preview) : 'Lecture du fichier…'}
            </p>
          </div>
          <label
            htmlFor={inputId}
            className="shrink-0 cursor-pointer text-[13px] leading-5 font-semibold text-primary hover:underline"
          >
            Changer de fichier
          </label>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'flex cursor-pointer items-center gap-3 rounded-card border border-dashed bg-card px-5 py-6 hover:border-primary/60',
            dragging && 'border-primary bg-sand-soft',
          )}
        >
          <FileText className="size-6 shrink-0" strokeWidth={1.5} aria-hidden />
          <span className="flex flex-col">
            <span className="text-[15px] leading-6 font-semibold">
              {file ? file.name : 'Déposez votre fichier ici, ou choisissez-le'}
            </span>
            <span className="text-[12px] leading-4 text-muted-foreground">
              Excel (.xlsx) ou CSV, une ligne par box : colonnes Référence (ou Numéro) et Loyer,
              Surface et Dépôt si vous les avez. 2 Mo et 1 000 lignes au plus.
            </span>
          </span>
        </label>
      )}

      {error ? <FormAlert>{error}</FormAlert> : null}

      {preview ? <PreviewTable preview={preview} /> : null}

      <StepActions
        start={
          <>
            <Button variant="outline" onClick={onBack}>
              Retour
            </Button>
            <Button variant="link" className="px-0" onClick={() => setMode('manual')}>
              Ajouter les box à la main
            </Button>
          </>
        }
        end={
          !preview && existing > 0 ? (
            <Button onClick={onDone}>Continuer</Button>
          ) : (
            <Button
              disabled={!file || toImport === 0 || send.isPending}
              onClick={() => file && send.mutate(file)}
            >
              {send.isPending ? 'Import en cours…' : importLabel(toImport || 0)}
            </Button>
          )
        }
      />
    </div>
  );
}

function PreviewTable({ preview }: { preview: UnitImportPreview }) {
  const shown = preview.units.slice(0, PREVIEW_ROWS);
  const more = preview.units.length - shown.length;
  const free = UNIT_STATUS.FREE;
  const n = preview.errors.length;
  return (
    <>
      {shown.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="overflow-x-auto rounded-card border bg-card px-4 py-2 sm:px-6">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b text-[12px] leading-4 font-medium tracking-[0.06em] text-muted-foreground uppercase">
                  <th className="w-[100px] py-3 pr-4 font-medium">Numéro</th>
                  <th className="w-[100px] py-3 pr-4 font-medium">Surface</th>
                  <th className="w-[100px] py-3 pr-4 font-medium">Loyer</th>
                  <th className="py-3 pr-4 font-medium">Dépôt</th>
                  <th className="w-[120px] py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody className="text-[15px] leading-6">
                {shown.map((u) => (
                  <tr key={u.line} className="border-b last:border-b-0">
                    <td className="py-3 pr-4 font-semibold">{u.reference}</td>
                    <td className="py-3 pr-4">{area(u.areaM2)}</td>
                    <td className="py-3 pr-4">{formatCents(u.monthlyRentCents)}</td>
                    <td className="py-3 pr-4">
                      {u.depositCents ? formatCents(u.depositCents) : '—'}
                    </td>
                    <td className="py-3">
                      <StatusBadge tone={free.tone}>{free.label}</StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {more > 0 ? (
            <p className="text-[12px] leading-4 text-muted-foreground">
              et {more} autre{more > 1 ? 's' : ''} box
            </p>
          ) : null}
        </div>
      ) : (
        <FormAlert>
          Aucun box à importer dans ce fichier. Corrigez les lignes ci-dessous, puis choisissez-le à
          nouveau.
        </FormAlert>
      )}
      {n > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="font-medium">
            {n} ligne{n > 1 ? 's' : ''} ignorée{n > 1 ? 's' : ''}
            {shown.length > 0 ? ' : les autres box seront importés.' : '.'}
          </p>
          <ul className="max-h-48 divide-y overflow-y-auto rounded-md border bg-card">
            {preview.errors.map((e) => (
              <li key={`${e.line}-${e.message}`} className="flex gap-3 px-4 py-2 text-[13px]">
                <span className="tabular w-16 shrink-0 text-muted-foreground">Ligne {e.line}</span>
                <span>
                  {e.reference ? <span className="font-medium">{e.reference} : </span> : null}
                  {e.message}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
