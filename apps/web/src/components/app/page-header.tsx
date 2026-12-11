'use client';

import { type ReactNode, useEffect } from 'react';

/** Titre de page en serif (charte), description facultative et action principale à droite. */
export function PageHeader({
  title,
  heading,
  description,
  action,
}: {
  title: string;
  /** Contenu du titre s'il est mis en forme ; `title` reste le titre de l'onglet. */
  heading?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  // Titre de l'onglet du navigateur : « Sites et box · Loumybox ».
  useEffect(() => {
    document.title = `${title} · Loumybox`;
  }, [title]);
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
          {heading ?? title}
        </h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {action ? (
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row [&>*]:w-full sm:[&>*]:flex-1 md:[&>*]:w-auto md:[&>*]:flex-none">
          {action}
        </div>
      ) : null}
    </div>
  );
}
