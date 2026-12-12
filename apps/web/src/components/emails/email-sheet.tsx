'use client';

import type { CompanyEmailDetail } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Reply } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { SelectField } from '@/components/app/select-field';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { ComposeDialog } from '@/components/emails/compose-dialog';
import { EmailAttachments } from '@/components/emails/email-attachments';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { filedIn, replySubject, unitOptions } from '@/lib/emails';
import { useResetOnOpen } from '@/lib/form-errors';
import { formatDate } from '@/lib/format';
import { fullName } from '@/lib/labels';
import { keys, useEmail, useTenants, useVault } from '@/lib/queries';
import { useCompany } from '@/lib/session';

const time = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  })
    .format(new Date(value))
    .replace(':', ' h ');

/** Un email : texte, expéditeur, où il est rangé (modifiable), répondre au locataire. */
export function EmailSheet({
  emailId,
  onOpenChange,
  onOpenEmail,
}: {
  emailId: string | null;
  onOpenChange: (open: boolean) => void;
  onOpenEmail: (id: string) => void;
}) {
  const { company } = useCompany();
  const query = useEmail(company.id, emailId);
  const email = query.data;
  const [replying, setReplying] = useState(false);
  return (
    <Sheet open={emailId !== null} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-[560px]">
        {query.isError ? (
          <div className="p-6">
            <SheetTitle className="sr-only">Email</SheetTitle>
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : !email ? (
          <div className="p-6">
            <SheetTitle className="sr-only">Email</SheetTitle>
            <LoadingBlock lines={6} />
          </div>
        ) : (
          <>
            <SheetHeader className="gap-2 border-b p-6">
              <StatusBadge tone={email.direction === 'IN' ? 'attente' : 'libre'}>
                {email.direction === 'IN' ? 'Reçu' : 'Envoyé'}
              </StatusBadge>
              <SheetTitle className="font-serif text-[26px] leading-8 font-normal">
                {email.subject}
              </SheetTitle>
              <SheetDescription className="flex flex-col gap-0.5 text-[13px] leading-5">
                <span>De : {email.fromAddress}</span>
                <span>À : {email.toAddress}</span>
                <span>
                  Le {formatDate(email.receivedAt)} à {time(email.receivedAt)}
                </span>
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 p-6">
              <p className="text-[14px] leading-6 break-words whitespace-pre-wrap">
                {email.bodyText || 'Email sans texte.'}
              </p>
              <EmailAttachments email={email} companyId={company.id} />
              {email.tenant ? (
                <Button variant="outline" className="self-start" onClick={() => setReplying(true)}>
                  <Reply aria-hidden strokeWidth={1.5} />
                  {email.direction === 'IN' ? 'Répondre' : 'Écrire à nouveau'}
                </Button>
              ) : null}
              <FilingForm email={email} />
            </div>
            <ComposeDialog
              open={replying}
              onOpenChange={setReplying}
              tenantId={email.tenant?.id}
              subject={replySubject(email.subject)}
              replyToId={email.id}
              onSent={(sent) => onOpenEmail(sent.id)}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** « Rangé dans » : box et locataire, à corriger à la main. */
function FilingForm({ email }: { email: CompanyEmailDetail }) {
  const { company } = useCompany();
  const queryClient = useQueryClient();
  const vault = useVault(company.id);
  const tenants = useTenants(company.id);
  const [unitId, setUnitId] = useState('');
  const [tenantId, setTenantId] = useState('');
  useResetOnOpen(true, `${email.id}|${email.unit?.id ?? ''}|${email.tenant?.id ?? ''}`, () => {
    setUnitId(email.unit?.id ?? '');
    setTenantId(email.tenant?.id ?? '');
  });
  const save = useMutation({
    mutationFn: () =>
      api<CompanyEmailDetail>(`/companies/${company.id}/emails/${email.id}`, {
        method: 'PATCH',
        body: { unitId: unitId || null, tenantId: tenantId || null },
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(keys.email(company.id, email.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.allEmails(company.id) }),
        queryClient.invalidateQueries({ queryKey: keys.vault(company.id) }),
        // Ses pièces jointes changent de box et de locataire avec lui (W18).
        queryClient.invalidateQueries({ queryKey: ['companies', company.id, 'documents'] }),
      ]);
      toast.success(`Email rangé dans ${filedIn(updated) ?? 'la société'}.`);
    },
    onError: (error) => toast.error(error.message),
  });
  const changed = unitId !== (email.unit?.id ?? '') || tenantId !== (email.tenant?.id ?? '');
  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-[16px] leading-6 font-semibold">Rangé dans</h3>
        <p className="text-[13px] leading-5 text-muted-foreground">
          {filedIn(email) ?? 'Nulle part pour l’instant : choisissez le box ou le locataire.'}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Box" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">Aucun box</option>
          {vault.data
            ? unitOptions(vault.data).map((group) => (
                <optgroup key={group.site} label={group.site}>
                  {group.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </optgroup>
              ))
            : null}
        </SelectField>
        <SelectField
          label="Locataire"
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
        >
          <option value="">Aucun locataire</option>
          {tenants.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {fullName(t)}
            </option>
          ))}
        </SelectField>
      </div>
      <Button
        className="self-start"
        disabled={!changed || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? 'Enregistrement…' : 'Ranger l’email'}
      </Button>
    </section>
  );
}
