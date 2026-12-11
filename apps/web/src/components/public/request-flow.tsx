'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ApplicationCreated,
  DOCUMENT_TYPE_LABELS,
  emailSchema,
  type Me,
  passwordSchema,
  type PaymentPreference,
  type PublicSite,
  type PublicUnit,
} from '@loumybox/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { api, ApiError, NETWORK_MESSAGE, SERVER_MESSAGE } from '@/lib/api';
import { applyApiError } from '@/lib/form-errors';
import { formatCents, formatDate, parisToday } from '@/lib/format';
import { areaLabel, dueAtStart, modeTexts, requestPath } from '@/lib/public-site';
import { ME_KEY } from '@/lib/session';
import { cn } from 'cn';
import { RequestSummary } from './request-summary';

const STEPS = ['Votre box', 'Votre compte', 'Paiement'] as const;

/** Ce qui est saisi au fil des étapes ; gardé dans l'onglet pour survivre à une connexion. */
type Draft = {
  startDate: string;
  usage: string;
  firstName: string;
  lastName: string;
  phone: string;
  payment: PaymentPreference;
};
const storageKey = (slug: string, unitId: string) => `loumybox.demande.${slug}.${unitId}`;
/** Nom et téléphone, repris d'une demande à l'autre dans le même onglet. */
const CONTACT_KEY = 'loumybox.demande.contact';

function useDraft(slug: string, unitId: string) {
  const [draft, setDraft] = useState<Draft>({
    startDate: '',
    usage: '',
    firstName: '',
    lastName: '',
    phone: '',
    payment: 'TRANSFER',
  });
  useEffect(() => {
    try {
      const contact = sessionStorage.getItem(CONTACT_KEY);
      const saved = sessionStorage.getItem(storageKey(slug, unitId));
      setDraft((d) => ({
        ...d,
        ...(contact ? (JSON.parse(contact) as Partial<Draft>) : {}),
        ...(saved ? (JSON.parse(saved) as Partial<Draft>) : {}),
      }));
    } catch {
      // Navigation privée : on repart de zéro.
    }
  }, [slug, unitId]);
  const update = (patch: Partial<Draft>) =>
    setDraft((d) => {
      const next = { ...d, ...patch };
      try {
        sessionStorage.setItem(storageKey(slug, unitId), JSON.stringify(next));
        const { firstName, lastName, phone } = next;
        sessionStorage.setItem(CONTACT_KEY, JSON.stringify({ firstName, lastName, phone }));
      } catch {
        // Sans stockage, le tunnel marche dans l'onglet.
      }
      return next;
    });
  const clear = () => {
    try {
      sessionStorage.removeItem(storageKey(slug, unitId));
    } catch {
      // idem
    }
  };
  return { draft, update, clear };
}

/**
 * Tunnel de demande (maquettes « Web / E / 02 à 06 ») : le box et la date d'entrée, le compte
 * (création ou connexion), le mode de paiement, puis l'envoi. L'étape est dans l'adresse
 * (`&etape=2`) : la connexion ramène au bon endroit.
 */
export function RequestFlow({
  site,
  unit,
  step: initialStep,
}: {
  site: PublicSite;
  unit: PublicUnit;
  step: number;
}) {
  const router = useRouter();
  const { draft, update, clear } = useDraft(site.publicSlug, unit.id);
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: ({ signal }) => api<Me>('/me', { signal }),
    retry: false,
  });
  const [sent, setSent] = useState<ApplicationCreated | null>(null);
  const step = Math.min(Math.max(initialStep, 1), 3);
  const go = (n: number) => router.push(requestPath(site.publicSlug, unit.id, n), { scroll: true });

  // Étape 3 sans compte (adresse tapée à la main) : retour à l'étape du compte.
  useEffect(() => {
    if (step === 3 && me.isError) go(2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, me.isError]);

  if (sent) {
    return (
      <Sent site={site} unit={unit} sent={sent} email={me.data?.email} payment={draft.payment} />
    );
  }

  return (
    <main className="mx-auto flex max-w-[740px] flex-col gap-6 px-2 py-6 lg:max-w-[1100px] lg:px-28 lg:py-8">
      {step === 1 ? (
        <Link
          href={`/sites/${site.publicSlug}#box`}
          className="flex items-center gap-2 text-[13px] font-semibold text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {site.name}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => go(step - 1)}
          className="flex items-center gap-2 self-start text-[13px] font-semibold text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Étape précédente
        </button>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-[12px] leading-4 text-muted-foreground">
          Étape {step} sur {STEPS.length} · {STEPS[step - 1]}
        </p>
        <div className="flex gap-1" aria-hidden>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn('h-1 flex-1 rounded-[2px]', i < step ? 'bg-primary' : 'bg-border')}
            />
          ))}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_256px]">
        <div className="flex min-w-0 flex-col gap-5">
          {step === 1 ? (
            <BoxStep site={site} unit={unit} draft={draft} update={update} onNext={() => go(2)} />
          ) : step === 2 ? (
            <AccountStep
              site={site}
              unit={unit}
              me={me.data ?? null}
              loading={me.isPending}
              draft={draft}
              update={update}
              onNext={() => go(3)}
            />
          ) : (
            <PaymentStep
              site={site}
              unit={unit}
              draft={draft}
              update={update}
              onSent={(result) => {
                clear();
                setSent(result);
                window.scrollTo({ top: 0 });
              }}
              onTaken={() => router.push(`/sites/${site.publicSlug}#box`)}
            />
          )}
        </div>
        <RequestSummary site={site} unit={unit} startDate={draft.startDate} />
      </div>
    </main>
  );
}

function Heading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-serif text-[32px] leading-10 lg:text-[40px] lg:leading-[48px]">
        {title}
      </h1>
      <p className="text-muted-foreground">{children}</p>
    </div>
  );
}

// ─── 1. Votre box ────────────────────────────────────────────────────────────

function BoxStep({
  site,
  unit,
  draft,
  update,
  onNext,
}: {
  site: PublicSite;
  unit: PublicUnit;
  draft: Draft;
  update: (p: Partial<Draft>) => void;
  onNext: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const today = parisToday();
  const texts = modeTexts(site.rentalMode, site.companyName);
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.startDate && draft.startDate < today) {
          return setError('La date d’entrée ne peut pas être passée.');
        }
        onNext();
      }}
    >
      <Heading title="Votre box">
        Vérifiez le box choisi et indiquez quand vous souhaitez entrer.
      </Heading>
      <div className="flex flex-col gap-2 rounded-card border bg-card p-5">
        <h2 className="font-serif text-[24px] leading-8">Box {unit.reference}</h2>
        <dl className="flex flex-col text-[13px] leading-5">
          {[
            ['Surface', areaLabel(unit.areaM2) ?? '—'],
            ['Loyer', `${formatCents(unit.monthlyRentCents)} par mois`],
            [
              'Mode',
              site.rentalMode === 'DIRECT'
                ? 'Location directe'
                : 'Demande à valider par le propriétaire',
            ],
            ['Réservation', texts.detail],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-b py-2.5 last:border-b-0">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-col gap-4 rounded-card border bg-card p-5">
        <h2 className="text-[15px] leading-6 font-semibold">Votre entrée</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Date d’entrée souhaitée (facultative)"
            type="date"
            min={today}
            value={draft.startDate}
            error={error ?? undefined}
            onChange={(e) => {
              setError(null);
              update({ startDate: e.target.value });
            }}
          />
          <FormField
            label="Usage du box (facultatif)"
            placeholder="Meubles et cartons"
            maxLength={200}
            value={draft.usage}
            onChange={(e) => update({ usage: e.target.value })}
          />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit">Continuer</Button>
      </div>
    </form>
  );
}

// ─── 2. Votre compte ─────────────────────────────────────────────────────────

const phoneRule = z
  .string()
  .trim()
  .min(1, { error: 'Indiquez votre numéro de téléphone.' })
  .regex(/^\+?[0-9 .()-]{6,20}$/, { error: 'Ce numéro semble incomplet. Vérifiez-le.' });

const registerForm = z
  .object({
    firstName: z.string().trim().min(1, { error: 'Indiquez votre prénom.' }).max(100),
    lastName: z.string().trim().min(1, { error: 'Indiquez votre nom.' }).max(100),
    email: z
      .string()
      .trim()
      .min(1, { error: 'Indiquez votre adresse email.' })
      .refine((v) => emailSchema.safeParse(v).success, {
        error: 'Cette adresse email semble incomplète. Vérifiez-la.',
      }),
    phone: phoneRule,
    password: passwordSchema,
    confirm: z.string(),
    acceptTerms: z.boolean().refine((v) => v, {
      error: 'Acceptez les conditions d’utilisation pour créer votre compte.',
    }),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    error: 'Les deux mots de passe ne sont pas identiques.',
  });
type RegisterValues = z.infer<typeof registerForm>;

const contactForm = z.object({
  firstName: z.string().trim().min(1, { error: 'Indiquez votre prénom.' }).max(100),
  lastName: z.string().trim().min(1, { error: 'Indiquez votre nom.' }).max(100),
  phone: phoneRule,
});
type ContactValues = z.infer<typeof contactForm>;

function AccountStep({
  site,
  unit,
  me,
  loading,
  draft,
  update,
  onNext,
}: {
  site: PublicSite;
  unit: PublicUnit;
  me: Me | null;
  loading: boolean;
  draft: Draft;
  update: (p: Partial<Draft>) => void;
  onNext: () => void;
}) {
  if (loading) return <Heading title="Votre compte">Un instant…</Heading>;
  return me ? (
    <ContactForm me={me} draft={draft} update={update} onNext={onNext} />
  ) : (
    <RegisterForm
      loginHref={`/connexion?suite=${encodeURIComponent(requestPath(site.publicSlug, unit.id, 2))}`}
      draft={draft}
      update={update}
      onNext={onNext}
    />
  );
}

/** Déjà connecté : on vérifie le nom et le téléphone, qui vont sur la fiche locataire. */
function ContactForm({
  me,
  draft,
  update,
  onNext,
}: {
  me: Me;
  draft: Draft;
  update: (p: Partial<Draft>) => void;
  onNext: () => void;
}) {
  const { register, handleSubmit, formState } = useForm<ContactValues>({
    resolver: zodResolver(contactForm),
    defaultValues: {
      firstName: draft.firstName || me.firstName,
      lastName: draft.lastName || me.lastName,
      phone: draft.phone || me.phone || '',
    },
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={handleSubmit((values) => {
        update(values);
        onNext();
      })}
    >
      <Heading title="Votre compte">
        Vous êtes connecté avec {me.email}. Vérifiez vos coordonnées pour le propriétaire.
      </Heading>
      <div className="grid gap-4 rounded-card border bg-card p-5 sm:grid-cols-2">
        <FormField
          label="Prénom"
          autoComplete="given-name"
          error={formState.errors.firstName?.message}
          {...register('firstName')}
        />
        <FormField
          label="Nom"
          autoComplete="family-name"
          error={formState.errors.lastName?.message}
          {...register('lastName')}
        />
        <FormField
          label="Téléphone"
          type="tel"
          autoComplete="tel"
          error={formState.errors.phone?.message}
          {...register('phone')}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit">Continuer</Button>
      </div>
    </form>
  );
}

/** Pas de compte : on le crée ici (« Créez votre compte »), sans quitter le tunnel. */
function RegisterForm({
  loginHref,
  draft,
  update,
  onNext,
}: {
  loginHref: string;
  draft: Draft;
  update: (p: Partial<Draft>) => void;
  onNext: () => void;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, watch, formState } = useForm<RegisterValues>({
    resolver: zodResolver(registerForm),
    defaultValues: {
      firstName: draft.firstName,
      lastName: draft.lastName,
      email: '',
      phone: draft.phone,
      password: '',
      confirm: '',
      acceptTerms: false,
    },
  });
  const password = watch('password');
  const confirm = watch('confirm');
  const rules = [
    ['8 caractères minimum', password.length >= 8],
    ['Au moins un chiffre', /\d/.test(password)],
    ['Les deux mots de passe sont identiques', password.length > 0 && password === confirm],
  ] as const;

  async function onSubmit(values: RegisterValues) {
    setFormError(null);
    const { firstName, lastName, email, password, acceptTerms, phone } = values;
    const account = { firstName, lastName, email, password, acceptTerms };
    let res: Response;
    try {
      res = await fetch('/api/session/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-loumybox': '1' },
        body: JSON.stringify(account),
      });
    } catch {
      return setFormError(NETWORK_MESSAGE);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      if (body?.error?.code === 'EMAIL_TAKEN') {
        return setError('email', {
          message: 'Un compte existe déjà avec cette adresse. Connectez-vous pour continuer.',
        });
      }
      return setFormError(
        res.status < 500 && body?.error?.message ? body.error.message : SERVER_MESSAGE,
      );
    }
    update({ firstName: values.firstName, lastName: values.lastName, phone });
    await queryClient.invalidateQueries({ queryKey: ME_KEY });
    onNext();
  }

  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
      <Heading title="Créez votre compte">
        Il vous sert à suivre votre demande, signer le bail et retrouver vos paiements.
      </Heading>
      <div className="flex flex-col gap-4 rounded-card border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Prénom"
            autoComplete="given-name"
            error={formState.errors.firstName?.message}
            {...register('firstName')}
          />
          <FormField
            label="Nom"
            autoComplete="family-name"
            error={formState.errors.lastName?.message}
            {...register('lastName')}
          />
          <FormField
            label="Email"
            type="email"
            autoComplete="email"
            error={formState.errors.email?.message}
            {...register('email')}
          />
          <FormField
            label="Téléphone"
            type="tel"
            autoComplete="tel"
            error={formState.errors.phone?.message}
            {...register('phone')}
          />
          <FormField
            label="Mot de passe"
            type="password"
            autoComplete="new-password"
            error={formState.errors.password?.message}
            {...register('password')}
          />
          <FormField
            label="Confirmer le mot de passe"
            type="password"
            autoComplete="new-password"
            error={formState.errors.confirm?.message}
            {...register('confirm')}
          />
        </div>
        <ul
          className="flex flex-col gap-1 text-[12px] leading-4 text-muted-foreground"
          aria-label="Règles du mot de passe"
        >
          {rules.map(([label, ok]) => (
            <li key={label} className={cn('flex items-center gap-2', ok && 'text-foreground')}>
              <Check
                className={cn('size-3.5', ok ? 'text-status-libre' : 'opacity-40')}
                aria-hidden
              />
              {label}
              <span className="sr-only">{ok ? ' : respecté' : ' : pas encore'}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              {...register('acceptTerms')}
            />
            <span>J’accepte les conditions d’utilisation de Loumybox.</span>
          </label>
          {formState.errors.acceptTerms ? (
            <p className="text-[13px] leading-5 text-destructive">
              {formState.errors.acceptTerms.message}
            </p>
          ) : null}
        </div>
      </div>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-muted-foreground">
          Déjà un compte ?{' '}
          <Link href={loginHref} className="font-semibold text-primary hover:underline">
            Se connecter
          </Link>
        </p>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Création du compte…' : 'Créer mon compte et continuer'}
        </Button>
      </div>
    </form>
  );
}

// ─── 3. Paiement ─────────────────────────────────────────────────────────────

const PAYMENT_OPTIONS: {
  value: PaymentPreference | 'DIRECT_DEBIT';
  label: string;
  hint: string;
}[] = [
  { value: 'DIRECT_DEBIT', label: 'Prélèvement SEPA', hint: 'Bientôt disponible.' },
  {
    value: 'TRANSFER',
    label: 'Virement',
    hint: 'Vous virez le loyer, le propriétaire confirme la réception.',
  },
  {
    value: 'CHECK',
    label: 'Chèque',
    hint: 'Remis ou envoyé au propriétaire, qui confirme la réception.',
  },
  { value: 'CASH', label: 'Espèces', hint: 'Remises en main propre, contre reçu.' },
];

function PaymentStep({
  site,
  unit,
  draft,
  update,
  onSent,
  onTaken,
}: {
  site: PublicSite;
  unit: PublicUnit;
  draft: Draft;
  update: (p: Partial<Draft>) => void;
  onSent: (result: ApplicationCreated) => void;
  onTaken: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () =>
      api<ApplicationCreated>(`/public/sites/${site.publicSlug}/applications`, {
        method: 'POST',
        body: {
          unitId: unit.id,
          firstName: draft.firstName,
          lastName: draft.lastName,
          phone: draft.phone,
          paymentPreference: draft.payment,
          desiredStartDate: draft.startDate || null,
          usage: draft.usage.trim() || null,
        },
      }),
    onSuccess: onSent,
    onError: (e) => setError(applyApiError(e, () => false)),
  });
  const taken = send.error instanceof ApiError && send.error.code === 'UNIT_NOT_AVAILABLE';
  const missingContact = !draft.firstName || !draft.phone;
  const payee = draft.payment === 'CHECK' ? `Chèque à l’ordre de ${site.companyName}` : 'Total';

  return (
    <div className="flex flex-col gap-5">
      <Heading title="Comment paierez-vous ?">
        Choisissez votre mode de paiement habituel. Vous pourrez le changer plus tard.
      </Heading>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Mode de paiement</legend>
        {PAYMENT_OPTIONS.map((o) => {
          const disabled = o.value === 'DIRECT_DEBIT';
          const checked = o.value === draft.payment;
          return (
            <label
              key={o.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-card border bg-card p-4',
                checked && 'border-2 border-primary',
                disabled && 'cursor-not-allowed opacity-60',
              )}
            >
              <input
                type="radio"
                name="payment"
                value={o.value}
                checked={checked}
                disabled={disabled}
                onChange={() => update({ payment: o.value as PaymentPreference })}
                className="mt-1 size-4 accent-primary"
              />
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold">{o.label}</span>
                <span className="text-[13px] leading-5 text-muted-foreground">{o.hint}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-col gap-2 rounded-card border bg-card p-5">
        <h2 className="text-[15px] leading-6 font-semibold">
          {site.rentalMode === 'DIRECT' ? 'À votre entrée' : 'Après acceptation de votre demande'}
        </h2>
        <dl className="flex flex-col text-[13px] leading-5">
          <div className="flex justify-between border-b py-2.5">
            <dt className="text-muted-foreground">Premier loyer</dt>
            <dd className="font-medium">{formatCents(unit.monthlyRentCents)}</dd>
          </div>
          <div className="flex justify-between border-b py-2.5">
            <dt className="text-muted-foreground">Dépôt de garantie</dt>
            <dd className="font-medium">
              {unit.depositCents ? formatCents(unit.depositCents) : 'Aucun'}
            </dd>
          </div>
          <div className="flex items-center justify-between pt-3">
            <dt className="font-semibold">{payee}</dt>
            <dd className="text-[20px] leading-7 font-semibold">{formatCents(dueAtStart(unit))}</dd>
          </div>
        </dl>
      </div>
      {missingContact ? (
        <FormAlert>Il manque vos coordonnées : revenez à l’étape précédente.</FormAlert>
      ) : null}
      {error ? (
        <FormAlert>
          {error}
          {taken ? (
            <>
              {' '}
              <button
                type="button"
                className="font-semibold text-primary underline"
                onClick={onTaken}
              >
                Voir les box libres
              </button>
            </>
          ) : null}
        </FormAlert>
      ) : null}
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <p className="text-[12px] leading-4 text-muted-foreground">
          En envoyant, vous acceptez les conditions générales.
        </p>
        <Button
          disabled={send.isPending || missingContact || taken}
          onClick={() => {
            setError(null);
            send.mutate();
          }}
        >
          {send.isPending ? 'Envoi…' : 'Envoyer ma demande'}
        </Button>
      </div>
    </div>
  );
}

// ─── Demande envoyée ─────────────────────────────────────────────────────────

function Sent({
  site,
  unit,
  sent,
  email,
  payment,
}: {
  site: PublicSite;
  unit: PublicUnit;
  sent: ApplicationCreated;
  email: string | undefined;
  payment: PaymentPreference;
}) {
  const total = formatCents(dueAtStart(unit));
  const paymentLabel = { CHECK: 'Chèque', TRANSFER: 'Virement', CASH: 'Paiement en espèces' }[
    payment
  ];
  const steps = [
    {
      title: 'Demande envoyée',
      detail: `Aujourd’hui, ${formatDate(sent.createdAt)}`,
      tone: 'bg-status-libre',
    },
    {
      title: 'Réponse du propriétaire',
      detail: `Avant le ${formatDate(sent.expiresAt)}`,
      tone: 'bg-status-attente',
    },
    ...(site.documents.length > 0
      ? [
          {
            title: 'Vos pièces',
            detail: `À envoyer maintenant : ${site.documents
              .filter((d) => d.isRequired)
              .map((d) => DOCUMENT_TYPE_LABELS[d.type].toLowerCase())
              .join(', ')}`,
            tone: 'bg-status-attente',
          },
        ]
      : []),
    { title: 'Signature du bail', detail: 'Après acceptation', tone: 'bg-border' },
    {
      title: `${paymentLabel} de ${total} et code d’accès`,
      detail: 'Le code arrive dès réception du premier paiement',
      tone: 'bg-border',
    },
  ];
  return (
    <main className="mx-auto flex max-w-[460px] flex-col px-2 py-10">
      <div className="flex flex-col gap-5 rounded-card border bg-card p-6 lg:p-7">
        <span className="flex size-12 items-center justify-center rounded-full bg-secondary">
          <Check className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <h1 className="font-serif text-[32px] leading-10">Demande envoyée</h1>
        <p className="text-muted-foreground">
          {site.companyName} vous répond avant le {formatDate(sent.expiresAt)}, pour le box{' '}
          {sent.unit.reference}.{email ? ` Vous recevrez un email à ${email}.` : ''}
        </p>
        <ol className="flex flex-col">
          {steps.map((s) => (
            <li key={s.title} className="flex items-start gap-3 border-b py-3 last:border-b-0">
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', s.tone)} aria-hidden />
              <span className="flex flex-col">
                <span className="text-[13px] leading-5 font-semibold">{s.title}</span>
                <span className="text-[12px] leading-4 text-muted-foreground">{s.detail}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          {site.documents.length > 0 ? (
            <>
              <Button asChild>
                <Link href={`/espace/demandes/${sent.id}/pieces`}>Envoyer mes pièces</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/espace">Suivre ma demande</Link>
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link href="/espace">Suivre ma demande</Link>
            </Button>
          )}
          {site.documents.length === 0 ? (
            <Button variant="outline" asChild>
              <Link href={`/sites/${site.publicSlug}`}>Retour à {site.name}</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </main>
  );
}
