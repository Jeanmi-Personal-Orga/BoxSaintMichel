import type { ReactNode } from 'react';

/** Titre de page en serif (charte), description facultative et action principale à droite. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-[28px] leading-[36px] lg:text-[40px] lg:leading-[48px]">
          {title}
        </h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {action ? (
        <div className="flex shrink-0 gap-2 [&>*]:w-full md:[&>*]:w-auto">{action}</div>
      ) : null}
    </div>
  );
}
