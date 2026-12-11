'use client';

import type { TenantLease } from '@loumybox/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError } from '@/lib/api';

/** « Contacter le propriétaire » : message rangé dans ses emails, réponse par email. */
export function MessageDialog({ lease, trigger }: { lease: TenantLease; trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const owner = lease.company.contact?.name ?? lease.company.name;
  const send = useMutation({
    mutationFn: () =>
      api('/tenant/messages', { method: 'POST', body: { leaseId: lease.id, subject, body } }),
    onSuccess: () => {
      toast.success(`Message envoyé à ${owner}.`);
      setOpen(false);
      setSubject('');
      setBody('');
    },
  });
  const details =
    send.error instanceof ApiError && Array.isArray(send.error.details)
      ? (send.error.details as { path: string; message: string }[])
      : [];
  const fieldError = (path: string) => details.find((d) => d.path === path)?.message;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) send.reset();
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Écrire à {owner}</DialogTitle>
          <DialogDescription>
            Box {lease.unit.reference} · {lease.unit.site.name}. La réponse arrivera par email.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate();
          }}
        >
          {send.isError && !fieldError('subject') && !fieldError('body') ? (
            <FormAlert>{send.error.message}</FormAlert>
          ) : null}
          <FormField
            label="Objet"
            value={subject}
            maxLength={150}
            onChange={(e) => setSubject(e.target.value)}
            error={fieldError('subject')}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="message-body" className="text-[13px] leading-5 font-medium">
              Message
            </Label>
            <Textarea
              id="message-body"
              rows={6}
              value={body}
              maxLength={5000}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={fieldError('body') ? true : undefined}
            />
            {fieldError('body') ? (
              <p className="text-[13px] leading-5 text-destructive">{fieldError('body')}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={send.isPending}>
              {send.isPending ? 'Envoi…' : 'Envoyer le message'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
