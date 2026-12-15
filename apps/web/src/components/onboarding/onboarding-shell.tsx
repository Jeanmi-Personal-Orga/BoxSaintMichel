import type { Onboarding } from '@loumybox/shared';
import { Check } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  isDone,
  ONBOARDING_VIEWS,
  type OnboardingView,
  stepLabel,
  stepSummary,
  VIEW_TITLES,
} from '@/lib/onboarding';
import { cn } from 'cn';

/**
 * Cadre de la prise en main (maquette « Inscription · import des box ») : à gauche les étapes,
 * faites (coche bleu pétrole), en cours (numéro cerclé) ou à venir ; à droite l'étape ouverte.
 */
export function OnboardingShell({
  email,
  state,
  view,
  resume,
  onOpen,
  exitHref,
  children,
}: {
  email: string;
  state: Onboarding | null;
  view: OnboardingView;
  resume: OnboardingView | 'DONE';
  /** Revenir sur une étape déjà faite. */
  onOpen: (view: OnboardingView) => void;
  /** Avec déjà une société prête (W21) : revenir à l'espace sans finir. */
  exitHref?: string;
  children: ReactNode;
}) {
  const index = ONBOARDING_VIEWS.indexOf(view);
  return (
    <div className="flex min-h-screen flex-col gap-3 bg-background p-3 lg:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 rounded-[20px] border bg-card px-6 py-8 lg:w-[440px] lg:gap-10 lg:px-14 lg:py-12">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-serif text-[28px] leading-9">Loumybox</p>
          {exitHref ? (
            <Link
              href={exitHref}
              className="text-[13px] font-semibold text-primary underline-offset-4 hover:underline"
            >
              Revenir à mes sociétés
            </Link>
          ) : null}
        </div>
        <div className="flex flex-col gap-3">
          <p className="font-serif text-[28px] leading-9 lg:text-[40px] lg:leading-[48px]">
            Vos box en ligne, en quatre étapes.
          </p>
          <p className="text-[15px] leading-6 text-muted-foreground">
            Sans rendez-vous ni formation. Tout reste modifiable ensuite.
          </p>
        </div>
        <ol className="hidden flex-col lg:flex">
          <StepRow done title="Votre compte" summary={email} />
          {ONBOARDING_VIEWS.map((v, i) => {
            const done = isDone(v, resume);
            return (
              <StepRow
                key={v}
                number={i + 1}
                done={done}
                current={v === view}
                title={VIEW_TITLES[v]}
                summary={stepSummary(v, state)}
                onClick={done && v !== view ? () => onOpen(v) : undefined}
              />
            );
          })}
        </ol>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-6 px-1 pt-4 pb-12 sm:px-6 lg:px-20 lg:pt-14">
        <div className="flex flex-col gap-2">
          <p className="text-[12px] leading-4 text-muted-foreground">{stepLabel(view)}</p>
          <div className="flex gap-1" aria-hidden>
            {ONBOARDING_VIEWS.map((v, i) => (
              <span
                key={v}
                className={cn('h-1 flex-1 rounded-[2px]', i <= index ? 'bg-primary' : 'bg-border')}
              />
            ))}
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}

function StepRow({
  number,
  done,
  current = false,
  title,
  summary,
  onClick,
}: {
  number?: number;
  done: boolean;
  current?: boolean;
  title: string;
  summary: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] leading-5 font-semibold',
          done && !current
            ? 'bg-primary text-primary-foreground'
            : current
              ? 'border-[1.5px] border-primary text-primary'
              : 'border-[1.5px] border-border text-muted-foreground',
        )}
      >
        {done && !current ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : number}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 text-left">
        <span
          className={cn(
            'text-[13px] leading-5 font-semibold',
            !done && !current && 'text-muted-foreground',
          )}
        >
          {title}
          {done && !current ? <span className="sr-only"> (fait)</span> : null}
          {current ? <span className="sr-only"> (étape en cours)</span> : null}
        </span>
        <span className="truncate text-[12px] leading-4 text-muted-foreground">{summary}</span>
      </span>
    </>
  );
  return (
    <li className="border-b">
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="flex w-full items-start gap-3.5 py-3.5 hover:bg-sand-soft/60"
        >
          {content}
        </button>
      ) : (
        <div
          className="flex items-start gap-3.5 py-3.5"
          aria-current={current ? 'step' : undefined}
        >
          {content}
        </div>
      )}
    </li>
  );
}
