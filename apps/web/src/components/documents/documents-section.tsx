'use client';

import {
  type CompanyDocument,
  DOCUMENT_TYPE_LABELS,
  UPLOADABLE_DOCUMENT_TYPES,
} from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  Lock,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Section } from '@/components/app/section';
import { SelectField } from '@/components/app/select-field';
import { StatusBadge, type StatusTone } from '@/components/app/status-badge';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, fileUrl } from '@/lib/api';
import { formatShortDate } from '@/lib/format';
import { type DocumentFilter, useDocuments } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';
import { checkUpload, fileSize } from '@/lib/upload';

type UploadType = (typeof UPLOADABLE_DOCUMENT_TYPES)[number];
const SENSITIVE: CompanyDocument['type'][] = ['ID_DOCUMENT', 'PROOF_OF_ADDRESS', 'BANK_DETAILS'];

/** Revue d'un document déposé par le locataire ou le candidat. */
const REVIEW: Record<
  NonNullable<CompanyDocument['reviewStatus']>,
  { tone: StatusTone; label: string }
> = {
  PENDING: { tone: 'attente', label: 'À vérifier' },
  VALIDATED: { tone: 'libre', label: 'Validé' },
  REJECTED: { tone: 'impaye', label: 'Refusé' },
};

/** Déposé par le locataire depuis son espace : il se valide ou se refuse ici (W17). */
const fromTenantSpace = (d: CompanyDocument) =>
  d.reviewStatus !== null && d.applicationId === null && d.uploadedById !== null;

function UploadDialog({
  open,
  onOpenChange,
  attachTo,
  hint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  attachTo: Record<string, string>;
  hint: string;
}) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const id = useId();
  const [type, setType] = useState<UploadType>('LEASE');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = (next: boolean) => {
    if (!next) {
      setFile(null);
      setError(null);
      setType('LEASE');
    }
    onOpenChange(next);
  };
  const send = useMutation({
    mutationFn: (f: File) =>
      api<CompanyDocument>(
        `/companies/${company.id}/documents?${new URLSearchParams({ type, ...attachTo })}`,
        { method: 'POST', body: f },
      ),
    onSuccess: async (doc) => {
      await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
      toast.success(`Document ajouté : ${DOCUMENT_TYPE_LABELS[doc.type]}.`);
      close(false);
    },
    onError: (e) => setError(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-[28px] leading-9 font-normal">
            Ajouter un document
          </DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        <form
          id={`${id}-form`}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!file) return setError('Choisissez le fichier à envoyer.');
            const problem = checkUpload(file);
            if (problem) return setError(problem);
            send.mutate(file);
          }}
        >
          <SelectField
            label="Type de document"
            value={type}
            onChange={(e) => setType(e.target.value as UploadType)}
            hint={
              SENSITIVE.includes(type)
                ? 'Pièce personnelle : enregistrée chiffrée, invisible pour l’associé.'
                : undefined
            }
          >
            {UPLOADABLE_DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <label
            htmlFor={id}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-md border border-dashed p-6 hover:border-primary/60"
          >
            <Upload className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
            <span className="font-medium break-all">
              {file ? `${file.name} · ${fileSize(file.size)}` : 'Choisir un fichier'}
            </span>
            <span className="text-[13px] text-muted-foreground">
              PDF ou photo (JPEG, PNG, WebP), 10 Mo au plus.
            </span>
          </label>
          <input
            id={id}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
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
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            Annuler
          </Button>
          <Button type="submit" form={`${id}-form`} disabled={send.isPending}>
            {send.isPending ? 'Envoi…' : 'Envoyer le document'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Documents d'un box, d'un bail ou d'un locataire : liste, téléchargement, envoi et suppression.
 * `attachTo` dit à quoi rattacher un nouveau document (un bail donne aussi son box et son locataire).
 */
export function DocumentsSection({
  filter,
  attachTo,
  uploadHint,
  currentLeaseId,
}: {
  filter: DocumentFilter;
  attachTo: Record<string, string>;
  uploadHint: string;
  /** Pour signaler les documents du bail en cours. */
  currentLeaseId?: string | null;
}) {
  const { company } = useCompany();
  const editable = canEdit(company);
  const queryClient = useQueryClient();
  const docs = useDocuments(company.id, filter);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<CompanyDocument | null>(null);
  const [rejecting, setRejecting] = useState<CompanyDocument | null>(null);
  const [message, setMessage] = useState('');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
  const validate = useMutation({
    mutationFn: (d: CompanyDocument) =>
      api(`/companies/${company.id}/documents/${d.id}/validate`, { method: 'POST' }),
    onSuccess: async (_r, d) => {
      await refresh();
      toast.success(`Document validé : ${DOCUMENT_TYPE_LABELS[d.type]}.`);
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Section
      title="Documents"
      action={
        editable ? (
          <Button size="sm" variant="outline" onClick={() => setUploading(true)}>
            <Upload aria-hidden strokeWidth={1.5} />
            Ajouter un document
          </Button>
        ) : null
      }
    >
      {docs.isError ? (
        <ErrorState error={docs.error} onRetry={() => void docs.refetch()} />
      ) : !docs.data ? (
        <LoadingBlock lines={2} />
      ) : docs.data.length === 0 ? (
        <p className="text-muted-foreground">
          {editable
            ? 'Aucun document. Ajoutez le bail signé, l’état des lieux ou l’attestation d’assurance.'
            : 'Aucun document.'}
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-card border bg-card">
          {docs.data.map((d) => {
            // Pièce jointe d'un email : son nom de fichier dit mieux ce que c'est (W18).
            const label = d.fileName ?? DOCUMENT_TYPE_LABELS[d.type];
            const Icon = d.mimeType === 'application/pdf' ? FileText : ImageIcon;
            return (
              <li key={d.id} className="flex flex-col gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Icon
                    className="size-5 shrink-0 text-muted-foreground"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {label}
                      {SENSITIVE.includes(d.type) ? (
                        <Lock
                          className="size-3.5 text-muted-foreground"
                          strokeWidth={1.5}
                          aria-label="Chiffré"
                        />
                      ) : null}
                      {d.reviewStatus ? (
                        <StatusBadge tone={REVIEW[d.reviewStatus].tone} className="ml-1">
                          {REVIEW[d.reviewStatus].label}
                        </StatusBadge>
                      ) : null}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {formatShortDate(d.createdAt)} · {fileSize(d.sizeBytes)}
                      {currentLeaseId && d.leaseId === currentLeaseId ? ' · bail en cours' : ''}
                      {fromTenantSpace(d) ? ' · déposé par le locataire' : ''}
                      {d.emailMessageId ? ' · reçu par email' : ''}
                      {d.validUntil ? ` · valable jusqu’au ${formatShortDate(d.validUntil)}` : ''}
                    </span>
                  </span>
                  <Button variant="ghost" size="icon" asChild>
                    <a
                      href={fileUrl(`/companies/${company.id}/documents/${d.id}/file`)}
                      aria-label={`Télécharger : ${label}`}
                    >
                      <Download aria-hidden strokeWidth={1.5} />
                    </a>
                  </Button>
                  {editable && d.type !== 'RECEIPT' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Supprimer : ${label}`}
                      onClick={() => setDeleting(d)}
                    >
                      <Trash2 aria-hidden strokeWidth={1.5} />
                    </Button>
                  ) : null}
                </div>
                {editable && fromTenantSpace(d) && d.reviewStatus === 'PENDING' ? (
                  <div className="flex gap-2 pl-8">
                    <Button
                      size="sm"
                      aria-label={`Valider : ${label}`}
                      disabled={validate.isPending}
                      onClick={() => validate.mutate(d)}
                    >
                      <Check aria-hidden strokeWidth={1.5} />
                      Valider
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Refuser : ${label}`}
                      onClick={() => {
                        setMessage('');
                        setRejecting(d);
                      }}
                    >
                      <X aria-hidden strokeWidth={1.5} />
                      Refuser
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {editable ? (
        <>
          <UploadDialog
            open={uploading}
            onOpenChange={setUploading}
            attachTo={attachTo}
            hint={uploadHint}
          />
          <ConfirmDialog
            open={Boolean(rejecting)}
            onOpenChange={(o) => !o && setRejecting(null)}
            title={rejecting ? `Refuser : ${DOCUMENT_TYPE_LABELS[rejecting.type]} ?` : ''}
            description="Le locataire est prévenu par email et pourra en déposer un nouveau depuis son espace."
            confirmLabel="Refuser le document"
            pendingLabel="Envoi…"
            onConfirm={async () => {
              if (!rejecting) return;
              await api(`/companies/${company.id}/documents/${rejecting.id}/reject`, {
                method: 'POST',
                body: { message: message.trim() || undefined },
              });
              await refresh();
              toast.success(`Document refusé : ${DOCUMENT_TYPE_LABELS[rejecting.type]}.`);
            }}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor="reject-message" className="text-[13px] leading-5 font-medium">
                Message au locataire (facultatif)
              </Label>
              <Textarea
                id="reject-message"
                value={message}
                maxLength={500}
                placeholder="Par exemple : l’attestation ne mentionne pas le box."
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
          </ConfirmDialog>
          <ConfirmDialog
            open={Boolean(deleting)}
            onOpenChange={(o) => !o && setDeleting(null)}
            title={deleting ? `Supprimer : ${DOCUMENT_TYPE_LABELS[deleting.type]} ?` : ''}
            description="Le fichier est effacé définitivement. Téléchargez-le avant si vous voulez le garder."
            confirmLabel="Supprimer le document"
            onConfirm={async () => {
              if (!deleting) return;
              await api(`/companies/${company.id}/documents/${deleting.id}`, { method: 'DELETE' });
              await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
              toast.success(`Document supprimé : ${DOCUMENT_TYPE_LABELS[deleting.type]}.`);
            }}
          />
        </>
      ) : null}
    </Section>
  );
}
