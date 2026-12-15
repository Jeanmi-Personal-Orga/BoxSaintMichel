'use client';

import type { Onboarding } from '@loumybox/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { CompanyStep } from '@/components/onboarding/company-step';
import { OnboardingShell } from '@/components/onboarding/onboarding-shell';
import { PartnersStep } from '@/components/onboarding/partners-step';
import { SiteStep } from '@/components/onboarding/site-step';
import { UnitsStep } from '@/components/onboarding/units-step';
import { api } from '@/lib/api';
import { type OnboardingView, resumeView, unfinishedCompany } from '@/lib/onboarding';
import { keys } from '@/lib/queries';
import { ME_KEY, rememberCompany, useMe } from '@/lib/session';

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingFlow />
    </Suspense>
  );
}

/**
 * Prise en main (W7) : société, premier site, box, associés. L'étape vient de l'API (ce qui
 * existe déjà) : on reprend là où l'on s'était arrêté, même après s'être déconnecté.
 * `?societe=<id>` désigne la société ; sans lui, celle du propriétaire qui reste à finir.
 * `?nouvelle=1` commence une nouvelle société (page Sociétés).
 */
function OnboardingFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const me = useMe();
  // `?nouvelle=1` (« Ajouter une société », W21) : une nouvelle société, même si une autre reste à finir.
  const fresh = params.get('nouvelle') === '1';
  const companyId =
    params.get('societe') ??
    (me.data && !fresh ? (unfinishedCompany(me.data.companies)?.id ?? null) : null);

  const query = useQuery({
    queryKey: keys.onboarding(companyId ?? ''),
    queryFn: ({ signal }) => api<Onboarding>(`/companies/${companyId}/onboarding`, { signal }),
    enabled: Boolean(companyId),
  });
  const state = companyId ? (query.data ?? null) : null;
  const resume = resumeView(state);
  /** Étape ouverte à la main (« Retour ») ; sinon, celle où reprendre. */
  const [opened, setOpened] = useState<OnboardingView | null>(null);
  const view: OnboardingView = opened ?? (resume === 'DONE' ? 'PARTNERS' : resume);

  useEffect(() => {
    if (resume === 'DONE' && companyId) router.replace(`/gestion/${companyId}`);
  }, [resume, companyId, router]);

  /** Après chaque étape : relire l'état, et suivre l'étape où reprendre. */
  async function refresh(id = companyId) {
    if (id) await queryClient.invalidateQueries({ queryKey: ['companies', id] });
    setOpened(null);
  }

  const finish = useMutation({
    mutationFn: () =>
      api<Onboarding>(`/companies/${companyId}/onboarding/complete`, { method: 'POST' }),
    onSuccess: async () => {
      rememberCompany(companyId!);
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      router.replace(`/gestion/${companyId}`);
    },
  });

  if (me.isError)
    return (
      <Centered>
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </Centered>
    );
  if (query.isError) {
    return (
      <Centered>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Centered>
    );
  }
  if (!me.data || (companyId && !query.data) || resume === 'DONE') {
    return (
      <Centered>
        <LoadingBlock />
      </Centered>
    );
  }

  const back = (to: OnboardingView) => () => setOpened(to);

  return (
    <OnboardingShell
      email={me.data.email}
      state={state}
      view={view}
      resume={resume}
      onOpen={setOpened}
      exitHref={(() => {
        const ready = me.data.companies.find((c) => c.onboardedAt && c.id !== companyId);
        return ready ? `/gestion/${ready.id}/societes` : undefined;
      })()}
    >
      {view === 'COMPANY' || !state ? (
        <CompanyStep
          key={state?.company.id ?? 'new'}
          state={state}
          onSaved={async (id) => {
            await queryClient.invalidateQueries({ queryKey: ME_KEY });
            if (id !== companyId) router.replace(`/gestion/prise-en-main?societe=${id}`);
            await refresh(id);
          }}
        />
      ) : view === 'SITE' || !state.site ? (
        <SiteStep
          key={state.site?.id ?? 'new'}
          state={state}
          onBack={back('COMPANY')}
          onSaved={() => void refresh()}
        />
      ) : view === 'UNITS' ? (
        <UnitsStep state={state} onBack={back('SITE')} onDone={() => void refresh()} />
      ) : (
        <PartnersStep
          state={state}
          onBack={back('UNITS')}
          onChanged={() =>
            queryClient.invalidateQueries({ queryKey: keys.onboarding(state.company.id) })
          }
          onFinish={() => finish.mutate()}
          finishing={finish.isPending || finish.isSuccess}
        />
      )}
      {finish.isError ? <ErrorState error={finish.error} /> : null}
    </OnboardingShell>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex max-w-[640px] flex-col gap-6 px-4 py-16">{children}</main>;
}
