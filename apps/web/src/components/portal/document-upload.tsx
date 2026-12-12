'use client';

import {
  DOCUMENT_TYPE_LABELS,
  type TenantDocumentType,
  type TenantLease,
  TENANT_DOCUMENT_TYPES,
} from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, CircleAlert, Upload } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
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
import { checkUpload, fileSize } from '@/lib/upload';

const TYPE_LABELS: Record<TenantDocumentType, string> = {
  INSURANCE_CERTIFICATE: DOCUMENT_TYPE_LABELS.INSURANCE_CERTIFICATE,
  OTHER: 'Autre document',
};

/** Aujourd'hui en AAAA-MM-JJ, heure de Paris : plus tôt, l'attestation a expiré. */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/** Baux pour lesquels le locataire peut déposer un document : signés ou en cours. */
export const openLeases = (leases: TenantLease[]) => leases.filter((l) => l.status !== 'ENDED');

/**
 * « Déposer un document » (maquette « Navigation / 03 ») : l'attestation d'assurance, avec sa date
 * de fin, ou un autre document. Le propriétaire le valide ou le refuse.
 */
export function DocumentUploadDialog({
  open,
  onOpenChange,
  leases,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leases: TenantLease[];
  initial?: { leaseId: string; type: TenantDocumentType };
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [leaseId, setLeaseId] = useState(initial?.leaseId ?? leases[0]?.id ?? '');
  const [type, setType] = useState<TenantDocumentType>(initial?.type ?? 'INSURANCE_CERTIFICATE');
  const [validUntil, setValidUntil] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<{ validUntil?: string; form?: string }>({});

  const close = (next: boolean) => {
    if (!next) {
      setFile(null);
      setValidUntil('');
      setErrors({});
    }
    onOpenChange(next);
  };
  const send = useMutation({
    mutationFn: (f: File) => {
      const query = new URLSearchParams({ leaseId, type });
      if (type === 'INSURANCE_CERTIFICATE') query.set('validUntil', validUntil);
      return api(`/tenant/documents?${query}`, { method: 'POST', body: f });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tenant'] });
      toast.success('Document envoyé au propriétaire.');
      close(false);
    },
    onError: (e) => setErrors({ form: e.message }),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-[28px] leading-9 font-normal">
            Déposer un document
          </DialogTitle>
          <DialogDescription>
            Il est transmis au propriétaire, qui le vérifie. Vous le retrouvez dans vos documents.
          </DialogDescription>
        </DialogHeader>
        <form
          id={`${id}-form`}
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (type === 'INSURANCE_CERTIFICATE' && !validUntil) {
              return setErrors({ validUntil: 'Indiquez jusqu’à quand l’attestation est valable.' });
            }
            if (type === 'INSURANCE_CERTIFICATE' && validUntil < today()) {
              return setErrors({
                validUntil: 'Cette attestation a expiré. Envoyez celle de l’année en cours.',
              });
            }
            if (!file) return setErrors({ form: 'Choisissez le fichier à envoyer.' });
            const problem = checkUpload(file);
            if (problem) return setErrors({ form: problem });
            setErrors({});
            send.mutate(file);
          }}
        >
          {leases.length > 1 ? (
            <SelectField label="Box" value={leaseId} onChange={(e) => setLeaseId(e.target.value)}>
              {leases.map((l) => (
                <option key={l.id} value={l.id}>
                  Box {l.unit.reference} · {l.unit.site.name}
                </option>
              ))}
            </SelectField>
          ) : null}
          <SelectField
            label="Type de document"
            value={type}
            onChange={(e) => {
              setType(e.target.value as TenantDocumentType);
              setErrors({});
            }}
          >
            {TENANT_DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          {type === 'INSURANCE_CERTIFICATE' ? (
            <FormField
              label="Valable jusqu’au"
              type="date"
              min={today()}
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              error={errors.validUntil}
              hint="La date de fin indiquée sur l’attestation."
            />
          ) : null}
          <label
            htmlFor={id}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-md border border-dashed p-6 hover:border-primary/60"
          >
            <Upload className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
            <span className="font-medium break-all">
              {file ? `${file.name} · ${fileSize(file.size)}` : 'Choisir un fichier ou une photo'}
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
              setErrors({});
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          {errors.form ? (
            <p
              role="alert"
              className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
            >
              {errors.form}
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

/** Bandeau « Attestation d'assurance à déposer », pour le premier box qui en attend une. */
export function InsuranceBanner({
  leases,
  onUpload,
}: {
  leases: TenantLease[];
  onUpload: (leaseId: string) => void;
}) {
  const lease = leases.find((l) => l.insuranceNeeded);
  if (!lease) return null;
  return (
    <div className="flex flex-col gap-3 rounded-card bg-sand-soft p-4 sm:flex-row sm:items-center">
      <CircleAlert className="size-5 shrink-0 text-status-attente" strokeWidth={1.5} aria-hidden />
      <span className="flex flex-1 flex-col">
        <span className="text-[14px] leading-5 font-semibold">
          Attestation d’assurance à déposer
        </span>
        <span className="text-[12px] leading-4 text-muted-foreground">
          {lease.unit.site.name} la demande pour le box {lease.unit.reference}.
        </span>
      </span>
      <Button size="sm" variant="outline" onClick={() => onUpload(lease.id)}>
        <Camera aria-hidden strokeWidth={1.5} />
        Déposer
      </Button>
    </div>
  );
}
