'use client';

import type { CompanyEmailDetail } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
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
import { api } from '@/lib/api';
import { applyApiError, useResetOnOpen } from '@/lib/form-errors';
import { fullName } from '@/lib/labels';
import { keys, useTenants } from '@/lib/queries';
import { useCompany } from '@/lib/session';

/**
 * « Écrire à un locataire » : l'email part au nom de la société, la réponse revient sur son
 * adresse dédiée et se range ici. En réponse à un email, le locataire et l'objet sont repris.
 */
export function ComposeDialog({
  open,
  onOpenChange,
  tenantId: presetTenant,
  subject: presetSubject = '',
  replyToId,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantId?: string | null;
  subject?: string;
  replyToId?: string;
  onSent?: (email: CompanyEmailDetail) => void;
}) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const tenants = useTenants(company.id);
  const [tenantId, setTenantId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  useResetOnOpen(open, `${presetTenant ?? ''}|${replyToId ?? ''}`, () => {
    setTenantId(presetTenant ?? '');
    setSubject(presetSubject);
    setBody('');
    send.reset();
  });
  const send = useMutation({
    mutationFn: () =>
      api<CompanyEmailDetail | null>(`/companies/${company.id}/emails`, {
        method: 'POST',
        body: { tenantId, subject, body, ...(replyToId ? { replyToId } : {}) },
      }),
    onSuccess: async (email) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.allEmails(company.id) }),
        queryClient.invalidateQueries({ queryKey: keys.vault(company.id) }),
      ]);
      const tenant = tenants.data?.find((t) => t.id === tenantId);
      toast.success(`Email envoyé à ${tenant ? fullName(tenant) : 'votre locataire'}.`);
      onOpenChange(false);
      if (email) onSent?.(email);
    },
  });
  const errors: Record<string, string> = {};
  const general = send.isError
    ? applyApiError(send.error, (path, message) => {
        if (!['tenantId', 'subject', 'body'].includes(path)) return false;
        errors[path] = message;
        return true;
      })
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{replyToId ? 'Répondre' : 'Écrire à un locataire'}</DialogTitle>
          <DialogDescription>
            L’email part au nom de {company.name}. La réponse arrivera ici, rangée avec le box.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate();
          }}
        >
          {general ? <FormAlert>{general}</FormAlert> : null}
          <SelectField
            label="Locataire"
            value={tenantId}
            disabled={Boolean(replyToId && presetTenant)}
            onChange={(e) => setTenantId(e.target.value)}
            error={errors.tenantId}
          >
            <option value="">Choisir un locataire</option>
            {tenants.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {fullName(t)} · {t.email}
              </option>
            ))}
          </SelectField>
          <FormField
            label="Objet"
            value={subject}
            maxLength={150}
            onChange={(e) => setSubject(e.target.value)}
            error={errors.subject}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="compose-body" className="text-[13px] leading-5 font-medium">
              Message
            </Label>
            <Textarea
              id="compose-body"
              rows={8}
              value={body}
              maxLength={10000}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={errors.body ? true : undefined}
            />
            {errors.body ? (
              <p className="text-[13px] leading-5 text-destructive">{errors.body}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={send.isPending}>
              {send.isPending ? 'Envoi…' : 'Envoyer'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
