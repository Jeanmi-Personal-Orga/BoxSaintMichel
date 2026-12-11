'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type CandidateApplication, type LeaseSignInput, leaseSignSchema } from '@loumybox/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/app/form-field';
import { FormAlert } from '@/components/onboarding/step-parts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { calendarDay, dueAtEntry } from '@/lib/candidate';
import { formatCents, formatMonth } from '@/lib/format';
import { applyApiError } from '@/lib/form-errors';
import { fullName, PAYMENT_PREFERENCES } from '@/lib/labels';
import { areaLabel } from '@/lib/public-site';
import { keys } from '@/lib/queries';

type Lease = NonNullable<CandidateApplication['lease']>;

/** « Votre bail » puis « Bail signé » (maquettes « Web / E / 09 et 10 »). */
export function LeaseSign({
  application: a,
  lease,
}: {
  application: CandidateApplication;
  lease: Lease;
}) {
  const [signed, setSigned] = useState(Boolean(lease.signedAt));
  if (signed) return <Signed application={a} lease={lease} />;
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
        <h1 className="font-serif text-[36px] leading-[44px]">Votre bail</h1>
        <p className="text-muted-foreground">
          Lisez-le, puis signez en ligne. Cela prend une minute.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <LeaseText application={a} lease={lease} />
        <div className="flex flex-col gap-4">
          <SignForm application={a} onSigned={() => setSigned(true)} />
          <p className="flex items-start gap-3 rounded-xl bg-sand-soft p-4 text-[13px] leading-5">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            Signature simulée pendant la bêta : votre nom et la date sont enregistrés avec le bail.
            La signature électronique certifiée arrive plus tard.
          </p>
        </div>
      </div>
    </main>
  );
}

function LeaseText({ application: a, lease }: { application: CandidateApplication; lease: Lease }) {
  const area = areaLabel(a.unit.areaM2);
  const rows: [string, string][] = [
    ['Box', [a.unit.reference, area, a.unit.site.name].filter(Boolean).join(' · ')],
    ['Adresse', a.unit.site.address],
    ['Durée', 'Au mois, renouvelable'],
    ['Entrée', calendarDay(lease.startDate)],
    [
      'Loyer',
      `${formatCents(lease.monthlyRentCents)} par mois, payable le ${lease.paymentDay === 1 ? '1er' : lease.paymentDay}`,
    ],
    ['Dépôt de garantie', formatCents(lease.depositCents)],
    ['Préavis', 'Un mois'],
    ['Paiement', PAYMENT_PREFERENCES[a.paymentPreference]],
    ['Référence', lease.paymentReference],
  ];
  return (
    <section className="flex flex-col gap-4 rounded-card border bg-card p-5 lg:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-[24px] leading-8">
          Bail de location · Box {a.unit.reference}
        </h2>
        <p className="text-[13px] leading-5 text-muted-foreground">
          {a.company.name}, bailleur · {fullName(a.tenant)}, locataire
        </p>
      </div>
      <dl className="flex flex-col">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-4 border-b py-2.5 text-[13px] leading-5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2 text-[13px] leading-5 text-muted-foreground">
        <p>
          Le locataire utilise le box pour y entreposer des biens personnels ou professionnels, à
          l’exclusion de toute matière dangereuse, inflammable ou illicite, et de toute occupation
          comme logement.
        </p>
        <p>
          Le loyer est payé d’avance chaque mois. Le dépôt de garantie est rendu dans le mois qui
          suit la remise des clés ou du code, déduction faite des sommes dues. Chaque partie peut
          mettre fin au bail avec un préavis d’un mois.
        </p>
      </div>
    </section>
  );
}

function SignForm({
  application: a,
  onSigned,
}: {
  application: CandidateApplication;
  onSigned: () => void;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState, setError } = useForm<LeaseSignInput>({
    resolver: zodResolver(leaseSignSchema),
    defaultValues: { fullName: fullName(a.tenant) },
  });
  const sign = useMutation({
    mutationFn: (input: LeaseSignInput) =>
      api(`/me/applications/${a.id}/sign`, { method: 'POST', body: input }),
  });
  const onSubmit = handleSubmit(async (input) => {
    setFormError(null);
    try {
      await sign.mutateAsync(input);
      await queryClient.invalidateQueries({ queryKey: keys.candidate });
      onSigned();
    } catch (error) {
      setFormError(
        applyApiError(error, (path, message) => {
          if (path !== 'fullName') return false;
          setError('fullName', { message });
          return true;
        }),
      );
    }
  });
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-4 rounded-card border bg-card p-5 lg:p-6"
    >
      <h2 className="text-[18px] leading-6 font-semibold">Signer le bail</h2>
      <FormField
        label="Nom et prénom"
        autoComplete="name"
        error={formState.errors.fullName?.message}
        {...register('fullName')}
      />
      <div className="flex flex-col gap-2">
        <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            {...register('acceptTerms')}
          />
          <span>J’ai lu le bail et j’en accepte les conditions.</span>
        </label>
        {formState.errors.acceptTerms ? (
          <p className="text-[13px] leading-5 text-destructive">
            {formState.errors.acceptTerms.message}
          </p>
        ) : null}
      </div>
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? 'Signature…' : 'Signer le bail'}
      </Button>
      <p className="text-[12px] leading-4 text-muted-foreground">
        {a.company.name} active ensuite le bail ; il reste dans votre espace.
      </p>
    </form>
  );
}

function Signed({ application: a, lease }: { application: CandidateApplication; lease: Lease }) {
  const total = formatCents(dueAtEntry(a));
  const owner = a.company.contact?.name ?? a.company.name;
  const heading = {
    CHECK: `Remettez un chèque à l’ordre de ${a.company.name}`,
    TRANSFER: `Faites un virement à ${a.company.name}`,
    CASH: `Remettez ${total} en espèces à ${owner}`,
  }[a.paymentPreference];
  const received = { CHECK: 'le chèque', TRANSFER: 'le virement', CASH: 'le paiement' }[
    a.paymentPreference
  ];
  const rows: [string, string][] = [
    [
      `Premier loyer (${formatMonth(`${lease.startDate}T12:00:00Z`)})`,
      formatCents(lease.monthlyRentCents),
    ],
    ['Dépôt de garantie', formatCents(lease.depositCents)],
  ];
  return (
    <main className="mx-auto flex max-w-[480px] flex-col px-2 py-10">
      <div className="flex flex-col gap-5 rounded-card border bg-card p-6 lg:p-7">
        <span className="flex size-12 items-center justify-center rounded-full bg-secondary">
          <Check className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <h1 className="font-serif text-[32px] leading-10">Bail signé</h1>
        <p className="text-muted-foreground">
          Bienvenue chez {a.unit.site.name}. Il reste une étape avant de recevoir votre code
          d’accès.
        </p>
        <section className="flex flex-col gap-2 rounded-xl bg-sand-soft p-5">
          <h2 className="text-[16px] leading-6 font-semibold">{heading}</h2>
          <dl className="flex flex-col">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between border-b border-border/60 py-2 text-[13px]"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="tabular font-semibold">{value}</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between pt-3">
              <dt className="text-[13px] font-semibold">Total</dt>
              <dd className="tabular text-[22px] font-semibold">{total}</dd>
            </div>
          </dl>
          {a.paymentPreference === 'TRANSFER' ? (
            <dl className="mt-2 flex flex-col gap-1 text-[13px] leading-5">
              {a.company.bank ? (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">IBAN</dt>
                    <dd className="tabular text-right font-medium">{a.company.bank.iban}</dd>
                  </div>
                  {a.company.bank.bic ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">BIC</dt>
                      <dd className="tabular font-medium">{a.company.bank.bic}</dd>
                    </div>
                  ) : null}
                </>
              ) : null}
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Libellé</dt>
                <dd className="tabular font-medium">{lease.paymentReference}</dd>
              </div>
            </dl>
          ) : null}
        </section>
        <p className="flex items-start gap-3 rounded-xl bg-sand-soft p-4 text-[13px] leading-5">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Votre code d’accès au box apparaît dans votre espace dès que {owner} a marqué {received}{' '}
          comme reçu.
        </p>
        <Button asChild>
          <Link href="/espace">Accéder à mon espace</Link>
        </Button>
      </div>
    </main>
  );
}
