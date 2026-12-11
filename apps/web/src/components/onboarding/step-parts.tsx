import type { ReactNode } from 'react';

/** Titre et phrase d'une étape (« Ajoutez vos box »). */
export function StepHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-serif text-[28px] leading-9 lg:text-[40px] lg:leading-[48px]">{title}</h1>
      <p className="text-[15px] leading-6 text-muted-foreground">{children}</p>
    </div>
  );
}

/** Bas d'étape : Retour et lien à gauche, action principale à droite (une seule par écran). */
export function StepActions({ start, end }: { start?: ReactNode; end: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4">{start}</div>
      {end}
    </div>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-md border border-status-impaye/40 bg-status-impaye/10 px-4 py-3"
    >
      {children}
    </p>
  );
}
