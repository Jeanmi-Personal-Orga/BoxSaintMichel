'use client';

import {
  type Me,
  type PublicSite,
  type PublicUnit,
  type Visit,
  type VisitSlots,
} from '@loumybox/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api, ApiError, NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';
import { ME_KEY } from '@/lib/session';
import { slotDay, slotRange, slotsByDay, slotTime } from '@/lib/visits';
import { cn } from 'cn';

type Account = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  terms: boolean;
};
const EMPTY: Account = { firstName: '', lastName: '', email: '', password: '', terms: false };

/**
 * « Demander une visite » (maquettes « Web / F / 02 et 03 ») : jour, heure, box facultatif ;
 * création du compte sur place si besoin. Ouvert d'office avec `?visite=1` (retour de connexion).
 */
export function VisitDialog({ site, units }: { site: PublicSite; units: PublicUnit[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (params.get('visite') === '1') setOpen(true);
  }, [params]);
  const close = (o: boolean) => {
    setOpen(o);
    if (!o && params.get('visite')) router.replace(pathname, { scroll: false });
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <CalendarDays aria-hidden strokeWidth={1.5} />
        Demander une visite
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-[560px]">
          {open ? <VisitForm site={site} units={units} onClose={() => close(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function VisitForm({
  site,
  units,
  onClose,
}: {
  site: PublicSite;
  units: PublicUnit[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: ({ signal }) => api<Me>('/me', { signal }),
    retry: false,
  });
  const slots = useQuery({
    queryKey: ['public', site.publicSlug, 'visit-slots'],
    queryFn: ({ signal }) =>
      api<VisitSlots>(`/public/sites/${site.publicSlug}/visit-slots`, { signal }),
  });
  const days = slots.data ? slotsByDay(slots.data.slots) : [];
  const [day, setDay] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [unitId, setUnitId] = useState('');
  const [account, setAccount] = useState<Account>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Account | 'slot', string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Visit | null>(null);
  const currentDay = days.find((d) => d.key === day) ?? days[0];
  const signedIn = me.isSuccess;
  const set = (key: keyof Account, value: string | boolean) =>
    setAccount((a) => ({ ...a, [key]: value }));

  if (sent) {
    return (
      <>
        <DialogHeader>
          <DialogTitle className="font-serif text-[28px] font-normal">
            {sent.status === 'CONFIRMED' ? 'Visite confirmée' : 'Demande de visite envoyée'}
          </DialogTitle>
          <DialogDescription>
            {sent.status === 'CONFIRMED'
              ? `Votre créneau est réservé. Vous recevez la confirmation par email, puis un rappel la veille.`
              : `${site.companyName} confirme le créneau ou vous en propose un autre. Vous êtes prévenu par email.`}
          </DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col text-[13px]">
          {[
            ['Date', slotDay(sent.startsAt)],
            ['Heure', slotRange(sent.startsAt, sent.endsAt)],
            ['Lieu', site.address],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b py-2.5 last:border-b-0">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {slots.data?.visitorInstructions ? (
          <p className="rounded-xl bg-sand-soft p-3 text-[13px] leading-5">
            {slots.data.visitorInstructions}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="outline" asChild>
            <Link href="/espace">Voir dans mon espace</Link>
          </Button>
          <Button onClick={onClose}>Fermer</Button>
        </div>
      </>
    );
  }

  async function register() {
    const next: typeof errors = {};
    if (!account.firstName.trim()) next.firstName = 'Indiquez votre prénom.';
    if (!account.lastName.trim()) next.lastName = 'Indiquez votre nom.';
    if (!/^\S+@\S+\.\S+$/.test(account.email.trim())) next.email = 'Adresse email invalide.';
    if (account.password.length < 8 || !/\d/.test(account.password)) {
      next.password = '8 caractères minimum, dont un chiffre.';
    }
    if (!account.terms) next.terms = 'Acceptez les conditions pour créer votre compte.';
    if (Object.keys(next).length > 0) {
      setErrors((e) => ({ ...e, ...next }));
      return false;
    }
    let res: Response;
    try {
      res = await fetch('/api/session/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify({
          firstName: account.firstName.trim(),
          lastName: account.lastName.trim(),
          email: account.email.trim(),
          password: account.password,
          acceptTerms: true,
        }),
      });
    } catch {
      setFormError(NETWORK_MESSAGE);
      return false;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      if (body?.error?.code === 'EMAIL_TAKEN') {
        setErrors({
          email: 'Un compte existe déjà avec cette adresse. Connectez-vous pour continuer.',
        });
      } else {
        setFormError(
          res.status < 500 && body?.error?.message ? body.error.message : SERVER_MESSAGE,
        );
      }
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: ME_KEY });
    return true;
  }

  async function submit() {
    setErrors({});
    setFormError(null);
    if (!startsAt) {
      setErrors({ slot: 'Choisissez un jour et une heure.' });
      return;
    }
    setSending(true);
    try {
      if (!signedIn && !(await register())) return;
      const visit = await api<Visit>(`/public/sites/${site.publicSlug}/visits`, {
        method: 'POST',
        body: { startsAt, unitId: unitId || null },
      });
      await queryClient.invalidateQueries({ queryKey: ['public', site.publicSlug, 'visit-slots'] });
      setSent(visit);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SLOT_UNAVAILABLE') {
        setStartsAt(null);
        await slots.refetch();
      }
      setFormError(error instanceof ApiError ? error.message : SERVER_MESSAGE);
    } finally {
      setSending(false);
    }
  }

  const login = `/connexion?suite=${encodeURIComponent(`/sites/${site.publicSlug}?visite=1`)}`;
  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-serif text-[28px] font-normal">
          Demander une visite
        </DialogTitle>
        <DialogDescription>
          {site.name} · visite gratuite de {slots.data?.durationMinutes ?? 20} minutes avec le
          propriétaire
        </DialogDescription>
      </DialogHeader>
      {slots.isError ? (
        <FormAlert>Les créneaux ne se chargent pas. Réessayez dans un instant.</FormAlert>
      ) : !slots.data ? (
        <p className="text-[13px] text-muted-foreground">Chargement des créneaux…</p>
      ) : days.length === 0 ? (
        <FormAlert>Aucun créneau libre dans les 14 prochains jours.</FormAlert>
      ) : (
        <div className="flex flex-col gap-4">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Jour</legend>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {days.map((d) => {
                const active = d.key === currentDay?.key;
                return (
                  <button
                    key={d.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setDay(d.key);
                      setStartsAt(null);
                    }}
                    className={cn(
                      'flex min-w-[64px] shrink-0 flex-col items-center rounded-lg border px-3 py-2 text-[12px] leading-4',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-card hover:border-primary/40',
                    )}
                  >
                    <span>{d.weekday}</span>
                    <span className="font-semibold">{d.date}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-[13px] font-semibold">Heure</legend>
            <div className="flex flex-wrap gap-2">
              {currentDay?.slots.map((s) => {
                const active = s.startsAt === startsAt;
                return (
                  <button
                    key={s.startsAt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStartsAt(s.startsAt)}
                    className={cn(
                      'tabular rounded-lg border px-3 py-2 text-[13px] font-semibold',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'bg-card hover:border-primary/40',
                    )}
                  >
                    {slotTime(s.startsAt)}
                  </button>
                );
              })}
            </div>
            {errors.slot ? <p className="text-[13px] text-destructive">{errors.slot}</p> : null}
          </fieldset>
          {units.length > 0 ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="visit-unit" className="text-[13px] font-semibold">
                Box qui vous intéresse (facultatif)
              </label>
              <select
                id="visit-unit"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="h-10 rounded-md border bg-card px-3 text-[14px]"
              >
                <option value="">Pas encore choisi</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    Box {u.reference}
                    {u.areaM2 ? ` · ${String(u.areaM2).replace('.', ',')} m²` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {me.isPending ? null : signedIn ? (
            <p className="text-[13px] text-muted-foreground">
              Connecté comme {me.data.firstName} {me.data.lastName} ({me.data.email}).
            </p>
          ) : (
            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="mb-1 text-[13px] font-semibold">Votre compte</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="Prénom"
                  autoComplete="given-name"
                  value={account.firstName}
                  error={errors.firstName}
                  onChange={(e) => set('firstName', e.target.value)}
                />
                <FormField
                  label="Nom"
                  autoComplete="family-name"
                  value={account.lastName}
                  error={errors.lastName}
                  onChange={(e) => set('lastName', e.target.value)}
                />
                <FormField
                  label="Adresse email"
                  type="email"
                  autoComplete="email"
                  value={account.email}
                  error={errors.email}
                  onChange={(e) => set('email', e.target.value)}
                />
                <FormField
                  label="Mot de passe"
                  type="password"
                  autoComplete="new-password"
                  value={account.password}
                  error={errors.password}
                  onChange={(e) => set('password', e.target.value)}
                />
              </div>
              <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-primary"
                  checked={account.terms}
                  onChange={(e) => set('terms', e.target.checked)}
                />
                <span>J’accepte les conditions d’utilisation de Loumybox.</span>
              </label>
              {errors.terms ? <p className="text-[13px] text-destructive">{errors.terms}</p> : null}
              <p className="text-[12px] text-muted-foreground">
                8 caractères minimum, dont un chiffre · Déjà un compte ?{' '}
                <Link href={login} className="font-semibold text-primary hover:underline">
                  Se connecter
                </Link>
              </p>
            </fieldset>
          )}
          {formError ? <FormAlert>{formError}</FormAlert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button disabled={sending} onClick={() => void submit()}>
              {sending ? 'Envoi…' : 'Envoyer la demande de visite'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
