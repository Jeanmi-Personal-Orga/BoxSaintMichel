'use client';

import {
  type ApplicationDetail,
  type CandidateDocumentType,
  DOCUMENT_REQUEST_REASON_LABELS,
  DOCUMENT_REQUEST_REASONS,
  DOCUMENT_TYPE_LABELS,
  type DocumentRequestReason,
} from '@loumybox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { SelectField } from '@/components/app/select-field';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { FormAlert } from '@/components/onboarding/step-parts';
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
import { formatDate } from '@/lib/format';
import { applyApiError } from '@/lib/form-errors';
import { REVIEW_STATUS } from '@/lib/labels';
import { useApplication } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';
import { fileSize } from '@/lib/upload';

type Doc = ApplicationDetail['documents'][number];

/**
 * Pièces du candidat, une ligne par pièce demandée par le site : déposée ou non, à vérifier,
 * validée ou redemandée. Propriétaire et gestionnaire valident ou redemandent (parcours I).
 */
export function CandidateDocuments({
  applicationId,
  open,
}: {
  applicationId: string;
  /** Demande encore en attente : les décisions sur les pièces sont possibles. */
  open: boolean;
}) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const query = useApplication(company.id, applicationId);
  const [asking, setAsking] = useState<CandidateDocumentType | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return <LoadingBlock lines={2} />;
  const { documents, documentRequests, askedDocuments } = query.data;
  const editable = open && canEdit(company);

  async function validate(doc: Doc) {
    setBusy(doc.id);
    try {
      await api(`/companies/${company.id}/documents/${doc.id}/validate`, { method: 'POST' });
      await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
      toast.success(`${DOCUMENT_TYPE_LABELS[doc.type as CandidateDocumentType]} validée.`);
    } catch (error) {
      toast.error(applyApiError(error, () => false) ?? 'Un problème est survenu.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <ul className="flex flex-col divide-y rounded-card border bg-card">
        {askedDocuments.map(({ type, isRequired }) => {
          const doc = documents.find((d) => d.type === type);
          const request = documentRequests.find(
            (r) => r.documentType === type && r.status === 'OPEN',
          );
          const label = DOCUMENT_TYPE_LABELS[type];
          return (
            <li key={type} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  {label}
                  <span className="block text-[13px] text-muted-foreground">
                    {doc
                      ? `${doc.mimeType === 'application/pdf' ? 'PDF' : 'Photo'} · ${fileSize(doc.sizeBytes)} · reçue le ${formatDate(doc.createdAt)}${doc.validUntil ? ` · valable jusqu’au ${formatDate(`${doc.validUntil}T12:00:00Z`)}` : ''}`
                      : isRequired
                        ? 'Pas encore envoyée · exigée avant votre décision'
                        : 'Pas encore envoyée · attendue avant l’entrée'}
                  </span>
                </span>
                {request ? (
                  <StatusBadge tone="impaye">Redemandée</StatusBadge>
                ) : doc ? (
                  <StatusBadge tone={REVIEW_STATUS[doc.reviewStatus].tone}>
                    {REVIEW_STATUS[doc.reviewStatus].label}
                  </StatusBadge>
                ) : null}
                {doc ? (
                  <Button variant="ghost" size="icon" asChild>
                    <a
                      href={fileUrl(`/companies/${company.id}/documents/${doc.id}/file`)}
                      aria-label={`Télécharger : ${label}`}
                    >
                      <Download aria-hidden strokeWidth={1.5} />
                    </a>
                  </Button>
                ) : null}
              </div>
              {request ? (
                <p className="text-[13px] leading-5 text-muted-foreground">
                  {DOCUMENT_REQUEST_REASON_LABELS[request.reason]}
                  {request.message ? ` : « ${request.message} »` : ''}. Réponse attendue avant le{' '}
                  {formatDate(request.dueAt)}, sinon la demande est annulée.
                </p>
              ) : null}
              {editable && doc && !request ? (
                <div className="flex gap-2">
                  {doc.reviewStatus === 'PENDING' ? (
                    <Button size="sm" disabled={busy === doc.id} onClick={() => void validate(doc)}>
                      {busy === doc.id ? 'Validation…' : 'Valider'}
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => setAsking(type)}>
                    Redemander
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <AskAgainDialog applicationId={applicationId} type={asking} onClose={() => setAsking(null)} />
    </>
  );
}

function AskAgainDialog({
  applicationId,
  type,
  onClose,
}: {
  applicationId: string;
  type: CandidateDocumentType | null;
  onClose: () => void;
}) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<DocumentRequestReason>('ILLEGIBLE');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = type ? DOCUMENT_TYPE_LABELS[type] : '';

  async function submit() {
    if (!type) return;
    setPending(true);
    setError(null);
    try {
      await api(`/companies/${company.id}/applications/${applicationId}/document-requests`, {
        method: 'POST',
        body: { documentType: type, reason, message: message.trim() || null },
      });
      await queryClient.invalidateQueries({ queryKey: ['companies', company.id] });
      toast.success(`${label} redemandée. Le candidat a 7 jours pour la renvoyer.`);
      setMessage('');
      onClose();
    } catch (e) {
      setError(applyApiError(e, () => false));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={type !== null} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Redemander : {label.toLowerCase()}</DialogTitle>
          <DialogDescription>
            Le candidat reçoit un email avec le motif. Sans nouvelle pièce sous 7 jours, sa demande
            est annulée et le box redevient libre.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <SelectField
            label="Motif"
            value={reason}
            onChange={(e) => setReason(e.target.value as DocumentRequestReason)}
          >
            {DOCUMENT_REQUEST_REASONS.map((r) => (
              <option key={r} value={r}>
                {DOCUMENT_REQUEST_REASON_LABELS[r]}
              </option>
            ))}
          </SelectField>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ask-message" className="text-[13px] font-medium">
              Message au candidat (facultatif)
            </Label>
            <Textarea
              id="ask-message"
              value={message}
              maxLength={500}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Par exemple : la photo est coupée en bas."
            />
          </div>
          {error ? <FormAlert>{error}</FormAlert> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button disabled={pending} onClick={() => void submit()}>
            {pending ? 'Envoi…' : 'Redemander la pièce'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
