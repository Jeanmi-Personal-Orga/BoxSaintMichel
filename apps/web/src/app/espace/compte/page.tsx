'use client';

import type { PaymentPreference, TenantLease } from '@loumybox/shared';
import { BETA_PAYMENT_METHODS } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, LogOut, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/components/app/form-field';
import { SelectField } from '@/components/app/select-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { EmailDialog, PendingEmail } from '@/components/account/edit-dialogs';
import { MessageDialog } from '@/components/portal/message-dialog';
import { AppearanceCard } from '@/components/account/appearance-card';
import { PortalCard } from '@/components/portal/portal-cards';
import { PortalPage } from '@/components/portal/portal-page';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { initials } from '@/lib/candidate';
import { formatCents, formatDate } from '@/lib/format';
import { applyApiError } from '@/lib/form-errors';
import { PAYMENT_PREFERENCES } from '@/lib/labels';
import { keys } from '@/lib/queries';
import { ME_KEY, useMe, useSignOut } from '@/lib/session';

/** « Compte » (maquette « Navigation / 04 ») : coordonnées, locations, propriétaire, déconnexion. */
export default function AccountPage() {
  const me = useMe();
  const signOut = useSignOut();
  const user = me.data;
  return (
    <PortalPage title="Compte">
      {(leases) => (
        <>
          {user ? (
            <PortalCard>
              <div className="flex items-center gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-[14px] font-semibold">
                  {initials(user.firstName, user.lastName)}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-[18px] leading-6 font-semibold">
                    {user.firstName} {user.lastName}
                  </span>
                  <span className="truncate text-[13px] leading-5 text-muted-foreground">
                    {user.email}
                    {user.phone ? ` · ${user.phone}` : ''}
                  </span>
                </span>
              </div>
              <div className="flex flex-col gap-1 border-t pt-3 text-[13px] leading-5">
                <EmailDialog
                  email={user.email}
                  label="Modifier l’adresse email"
                  triggerClassName="h-auto self-start p-0 text-[13px] font-semibold"
                />
                {user.pendingEmail ? <PendingEmail pendingEmail={user.pendingEmail} /> : null}
              </div>
            </PortalCard>
          ) : null}
          <PortalCard title="Ma location">
            <ul className="flex flex-col">
              {leases.map((l) => (
                <li key={l.id}>
                  <Link
                    href={`/espace?bail=${l.id}`}
                    className="flex items-center gap-3 border-b py-3 last:border-b-0"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[14px] leading-5 font-semibold">
                        Box {l.unit.reference} · {l.unit.site.name}
                      </span>
                      <span className="text-[12px] leading-4 text-muted-foreground">
                        {formatCents(l.monthlyRentCents)} par mois · depuis le{' '}
                        {formatDate(l.startDate)}
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </PortalCard>
          {user ? <SettingsCard phone={user.phone} lease={leases[0]!} /> : null}
          <PortalCard title="Contacter le propriétaire">
            <ul className="flex flex-col">
              {leases
                .filter((l) => l.status !== 'ENDED')
                .map((l) => (
                  <li key={l.id} className="border-b py-3 last:border-b-0">
                    <MessageDialog
                      lease={l}
                      trigger={
                        <button type="button" className="flex w-full items-center gap-3 text-left">
                          <MessageCircle
                            className="size-5 text-muted-foreground"
                            strokeWidth={1.5}
                            aria-hidden
                          />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="text-[14px] leading-5 font-semibold">
                              {l.company.contact?.name ?? l.company.name}
                            </span>
                            <span className="text-[12px] leading-4 text-muted-foreground">
                              {l.company.name} · box {l.unit.reference}
                            </span>
                          </span>
                          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                        </button>
                      }
                    />
                  </li>
                ))}
            </ul>
          </PortalCard>
          <PortalCard>
            <AppearanceCard />
          </PortalCard>
          <Button variant="outline" className="text-primary" onClick={() => void signOut()}>
            <LogOut aria-hidden strokeWidth={1.5} />
            Se déconnecter
          </Button>
        </>
      )}
    </PortalPage>
  );
}

/** Téléphone et mode de paiement, appliqués à tous ses baux. */
function SettingsCard({ phone, lease }: { phone: string | null; lease: TenantLease }) {
  const queryClient = useQueryClient();
  const [phoneValue, setPhoneValue] = useState(phone ?? '');
  const [preference, setPreference] = useState<PaymentPreference>(lease.paymentPreference);
  const save = useMutation({
    mutationFn: () =>
      api('/tenant/profile', {
        method: 'PATCH',
        body: { phone: phoneValue.trim() || null, paymentPreference: preference },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ME_KEY }),
        queryClient.invalidateQueries({ queryKey: keys.tenantLeases }),
      ]);
      toast.success('Coordonnées enregistrées.');
    },
  });
  let phoneError: string | undefined;
  const general = save.isError
    ? applyApiError(save.error, (path, message) => {
        if (path !== 'phone') return false;
        phoneError = message;
        return true;
      })
    : null;
  return (
    <PortalCard title="Réglages">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        {general ? <FormAlert>{general}</FormAlert> : null}
        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            label="Téléphone"
            type="tel"
            autoComplete="tel"
            value={phoneValue}
            onChange={(e) => setPhoneValue(e.target.value)}
            error={phoneError}
          />
          <SelectField
            label="Mode de paiement"
            value={preference}
            onChange={(e) => setPreference(e.target.value as PaymentPreference)}
            hint="Le prélèvement arrivera après la bêta."
          >
            {BETA_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_PREFERENCES[m]}
              </option>
            ))}
          </SelectField>
        </div>
        <Button type="submit" className="self-start" disabled={save.isPending}>
          {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </form>
    </PortalCard>
  );
}
