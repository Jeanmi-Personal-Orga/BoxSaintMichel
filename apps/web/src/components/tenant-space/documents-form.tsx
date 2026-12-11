'use client';

import {
  type CandidateApplication,
  type CandidateDocumentType,
  DOCUMENT_REQUEST_REASON_LABELS,
  DOCUMENT_TYPE_LABELS,
} from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Check, FileText, Info, Lock } from 'lucide-react';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/app/status-badge';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { ApiError, api } from '@/lib/api';
import { BLUR_THRESHOLD, measureSharpness } from '@/lib/blur';
import {
  calendarDay,
  canSendDocuments,
  type DocumentState,
  documentRows,
  missingRequired,
} from '@/lib/candidate';
import { formatDate, parisToday } from '@/lib/format';
import { areaLabel } from '@/lib/public-site';
import { keys } from '@/lib/queries';
import { checkUpload, fileSize } from '@/lib/upload';
import { cn } from 'cn';

const HINTS: Record<CandidateDocumentType, string> = {
  ID_DOCUMENT:
    'Carte d’identité, passeport ou titre de séjour, recto et verso, en cours de validité.',
  PROOF_OF_ADDRESS: 'Facture ou avis d’imposition de moins de 3 mois.',
  INSURANCE_CERTIFICATE: 'Assurance des biens que vous stockez.',
  KBIS: 'Extrait de moins de 3 mois, pour un professionnel.',
};
const FORMATS = 'PDF, JPG ou PNG, 10 Mo max.';

/** « Vos pièces » (maquette « Web / E / 04 », dans l'espace candidat). */
export function DocumentsForm({ application: a }: { application: CandidateApplication }) {
  const [consent, setConsent] = useState(Boolean(a.documents.consentAt));
  const [open, setOpen] = useState<CandidateDocumentType | null>(null);
  const rows = documentRows(a);
  const missing = missingRequired(a);
  const editable = canSendDocuments(a);
  const owner = a.company.contact?.name ?? a.company.name;
  const area = areaLabel(a.unit.areaM2);

  return (
    <main className="mx-auto flex max-w-[1100px] flex-col gap-6 px-2 py-8 lg:px-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/espace"
          className="flex items-center gap-2 text-[13px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Mon box
        </Link>
        <h1 className="font-serif text-[36px] leading-[44px]">Vos pièces</h1>
        <p className="text-muted-foreground">
          {a.unit.site.name} demande ces documents pour étudier votre dossier.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y rounded-card border bg-card px-5">
            {rows.map((row) => (
              <DocumentRow
                key={row.type}
                application={a}
                row={row}
                open={open === row.type}
                onOpen={(o) => setOpen(o ? row.type : null)}
                editable={editable}
                consent={consent}
              />
            ))}
          </ul>
          <p className="flex items-center gap-3 rounded-xl bg-sand-soft px-4 py-3 text-[13px] leading-5">
            <Info className="size-4 shrink-0" aria-hidden />
            Sur téléphone, vous pouvez photographier vos pièces directement.
          </p>
          <section className="flex flex-col gap-4 rounded-card border bg-card p-5 lg:p-6">
            <h2 className="flex items-center gap-2 text-[18px] leading-6 font-semibold">
              <Lock className="size-5" aria-hidden />
              Vos documents et vos données
            </h2>
            <dl className="grid gap-4 text-[13px] leading-5 sm:grid-cols-2">
              {[
                ['À quoi ils servent', 'Étudier votre demande et établir votre bail.'],
                ['Qui les voit', `${owner} (${a.company.name}) et son gestionnaire, uniquement.`],
                [
                  'Combien de temps',
                  'Jusqu’à la fin du bail. Sans bail, ils sont supprimés 30 jours après la fin de la demande.',
                ],
                [
                  'Vos droits',
                  'Retirer une pièce pas encore validée ici ; pour le reste, écrire au propriétaire.',
                ],
              ].map(([title, text]) => (
                <div key={title}>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="text-muted-foreground">{text}</dd>
                </div>
              ))}
            </dl>
            <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={consent}
                disabled={Boolean(a.documents.consentAt)}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                J’accepte que ces documents soient transmis au propriétaire.
                {a.documents.consentAt ? (
                  <span className="block text-muted-foreground">
                    Accord donné le {formatDate(a.documents.consentAt)}.
                  </span>
                ) : null}
              </span>
            </label>
          </section>
        </div>
        <aside className="flex flex-col gap-4">
          <section className="flex flex-col gap-4 rounded-card border bg-card p-5">
            <h2 className="font-serif text-[24px] leading-8">Votre demande</h2>
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-md bg-secondary text-[13px] font-semibold">
                {a.unit.reference}
              </span>
              <span className="flex flex-col">
                <span className="text-[13px] font-semibold">
                  Box {a.unit.reference}
                  {area ? ` · ${area}` : ''}
                </span>
                <span className="text-[12px] text-muted-foreground">
                  {a.unit.site.name} · {a.company.name}
                </span>
              </span>
            </div>
            {a.desiredStartDate ? (
              <p className="flex justify-between border-t pt-3 text-[13px]">
                <span className="text-muted-foreground">Entrée souhaitée</span>
                <span className="font-semibold">{calendarDay(a.desiredStartDate)}</span>
              </p>
            ) : null}
          </section>
          <p className="flex items-start gap-3 rounded-xl bg-sand-soft p-4 text-[13px] leading-5">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {missing.length > 0
              ? `Il manque : ${missing.map((m) => DOCUMENT_TYPE_LABELS[m.type].toLowerCase()).join(', ')}. ${owner} ne peut pas accepter votre demande sans ces pièces.`
              : `Toutes les pièces exigées sont envoyées. ${owner} les vérifie avant de vous répondre.`}
          </p>
          <Button variant="outline" asChild>
            <Link href="/espace">Retour à mon box</Link>
          </Button>
        </aside>
      </div>
    </main>
  );
}

const ICON: Record<DocumentState, typeof Check> = {
  validated: Check,
  pending: Check,
  missing: FileText,
  requested: AlertCircle,
};

function DocumentRow({
  application: a,
  row,
  open,
  onOpen,
  editable,
  consent,
}: {
  application: CandidateApplication;
  row: ReturnType<typeof documentRows>[number];
  open: boolean;
  onOpen: (open: boolean) => void;
  editable: boolean;
  consent: boolean;
}) {
  const queryClient = useQueryClient();
  const label = DOCUMENT_TYPE_LABELS[row.type];
  const Icon = ICON[row.state];
  const [removing, setRemoving] = useState(false);
  const detail = {
    validated: 'Validée par le propriétaire.',
    pending: row.doc
      ? `Envoyée le ${formatDate(row.doc.createdAt)} · ${fileSize(row.doc.sizeBytes)}${row.doc.validUntil ? ` · valable jusqu’au ${calendarDay(row.doc.validUntil)}` : ''} · en vérification.`
      : '',
    missing:
      row.doc?.reviewStatus === 'REJECTED'
        ? 'Refusée : envoyez-en une nouvelle.'
        : `${row.isRequired ? '' : 'Peut être envoyée jusqu’au jour de l’entrée. '}${HINTS[row.type]} ${FORMATS}`,
    requested: row.request
      ? `À renvoyer avant le ${formatDate(row.request.dueAt)} : ${DOCUMENT_REQUEST_REASON_LABELS[row.request.reason].toLowerCase()}${row.request.message ? `, « ${row.request.message} »` : ''}.`
      : '',
  }[row.state];

  async function remove() {
    if (!row.doc) return;
    setRemoving(true);
    try {
      await api(`/me/applications/${a.id}/documents/${row.doc.id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: keys.candidate });
      toast.success(`${label} retirée.`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Un problème est survenu.');
    } finally {
      setRemoving(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex items-start gap-3">
        <Icon
          className={cn(
            'mt-0.5 size-4 shrink-0',
            row.state === 'validated' || row.state === 'pending'
              ? 'text-status-libre'
              : row.state === 'requested'
                ? 'text-status-impaye'
                : 'text-muted-foreground',
          )}
          aria-hidden
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[14px] leading-5 font-semibold">{label}</span>
          <span
            className={cn(
              'text-[12px] leading-4',
              row.state === 'requested' ? 'text-status-impaye' : 'text-muted-foreground',
            )}
          >
            {detail}
          </span>
        </div>
        {row.state === 'validated' ? (
          <StatusBadge tone="libre">Validée</StatusBadge>
        ) : !editable ? null : row.state === 'missing' && !row.isRequired && !open ? (
          <div className="flex items-center gap-2">
            <StatusBadge tone="occupe">Avant l’entrée</StatusBadge>
            <Button variant="outline" size="sm" onClick={() => onOpen(true)}>
              Importer
            </Button>
          </div>
        ) : !open ? (
          <div className="flex items-center gap-1">
            {row.state === 'pending' ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                disabled={removing}
                onClick={() => void remove()}
              >
                Retirer
              </Button>
            ) : null}
            <Button
              variant={row.state === 'pending' ? 'ghost' : 'outline'}
              size="sm"
              className={row.state === 'pending' ? 'text-primary' : undefined}
              onClick={() => onOpen(true)}
            >
              {row.state === 'pending' ? 'Remplacer' : 'Importer'}
            </Button>
          </div>
        ) : null}
      </div>
      {open ? (
        <UploadPanel
          application={a}
          type={row.type}
          consent={consent}
          onDone={() => onOpen(false)}
        />
      ) : null}
    </li>
  );
}

function UploadPanel({
  application: a,
  type,
  consent,
  onDone,
}: {
  application: CandidateApplication;
  type: CandidateDocumentType;
  consent: boolean;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [validUntil, setValidUntil] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const needsDate = type === 'ID_DOCUMENT';

  async function choose(chosen: File | undefined) {
    setFileError(null);
    setFile(null);
    if (!chosen) return;
    const problem = checkUpload(chosen);
    if (problem) {
      setFileError(problem);
      return;
    }
    const sharpness = await measureSharpness(chosen);
    if (sharpness !== null && sharpness < BLUR_THRESHOLD) {
      setFileError(
        'Cette photo est floue : le texte ne se lirait pas. Posez la pièce à plat, en pleine lumière, tenez le téléphone immobile et reprenez la photo. Vous pouvez aussi envoyer un PDF.',
      );
      return;
    }
    setFile(chosen);
  }

  async function send() {
    setFormError(null);
    setDateError(null);
    if (!file) {
      setFileError('Choisissez un fichier.');
      return;
    }
    if (needsDate && !validUntil) {
      setDateError('Indiquez la date de fin de validité de la pièce.');
      return;
    }
    if (needsDate && validUntil < parisToday()) {
      setDateError(
        'Cette pièce a expiré. Envoyez une pièce en cours de validité, ou le récépissé de renouvellement.',
      );
      return;
    }
    if (!consent) {
      setFormError(
        'Cochez d’abord « J’accepte que ces documents soient transmis au propriétaire », plus bas.',
      );
      return;
    }
    const query = new URLSearchParams({ type });
    if (needsDate) query.set('validUntil', validUntil);
    if (!a.documents.consentAt) query.set('consent', '1');
    setSending(true);
    try {
      await api(`/me/applications/${a.id}/documents?${query}`, { method: 'POST', body: file });
      await queryClient.invalidateQueries({ queryKey: keys.candidate });
      toast.success(`${DOCUMENT_TYPE_LABELS[type]} envoyée.`);
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'DOCUMENT_EXPIRED')
        setDateError(error.message);
      else
        setFormError(
          error instanceof ApiError ? error.message : 'Un problème est survenu. Réessayez.',
        );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-background p-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-file`} className="text-[13px] font-medium">
          Fichier
        </label>
        <input
          ref={input}
          id={`${id}-file`}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="text-[13px] file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-[13px]"
          aria-invalid={Boolean(fileError)}
          aria-describedby={fileError ? `${id}-file-error` : undefined}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
        {fileError ? (
          <p id={`${id}-file-error`} className="text-[13px] leading-5 text-destructive">
            {fileError}
          </p>
        ) : null}
      </div>
      {needsDate ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-date`} className="text-[13px] font-medium">
            Valable jusqu’au
          </label>
          <input
            id={`${id}-date`}
            type="date"
            min={parisToday()}
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            className="h-10 w-48 rounded-md border bg-card px-3 text-[14px]"
            aria-invalid={Boolean(dateError)}
            aria-describedby={dateError ? `${id}-date-error` : undefined}
          />
          {dateError ? (
            <p id={`${id}-date-error`} className="text-[13px] leading-5 text-destructive">
              {dateError}
            </p>
          ) : null}
        </div>
      ) : null}
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="flex gap-2">
        <Button size="sm" disabled={sending} onClick={() => void send()}>
          {sending ? 'Envoi…' : 'Envoyer la pièce'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Annuler
        </Button>
      </div>
    </div>
  );
}
