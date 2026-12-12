'use client';

import type { CompanyEmail } from '@loumybox/shared';
import { Paperclip, Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { SelectField } from '@/components/app/select-field';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { attachmentsLabel, correspondent, correspondentInitials, filedIn } from '@/lib/emails';
import { formatDate } from '@/lib/format';
import { fullName } from '@/lib/labels';
import { type EmailFilter, useEmails, useTenants } from '@/lib/queries';
import { useCompany } from '@/lib/session';
import { cn } from 'cn';

export type EmailView = {
  direction?: 'IN' | 'OUT';
  siteId?: string;
  unitId?: string;
  tenantId?: string;
  unfiled?: boolean;
};

const DIRECTIONS = [
  [undefined, 'Tous'],
  ['IN', 'Reçus'],
  ['OUT', 'Envoyés'],
] as const;

/** « Emails » (maquette « Navigation / 02 ») : filtres, tableau De · Objet · Rangé dans. */
export function EmailsPanel({
  title,
  view,
  onViewChange,
  onOpen,
}: {
  title: string;
  view: EmailView;
  onViewChange: (view: EmailView) => void;
  onOpen: (id: string) => void;
}) {
  const { company } = useCompany();
  const tenants = useTenants(company.id);
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const filter: EmailFilter = {
    ...(view.direction ? { direction: view.direction } : {}),
    ...(view.siteId ? { siteId: view.siteId } : {}),
    ...(view.unitId ? { unitId: view.unitId } : {}),
    ...(view.tenantId ? { tenantId: view.tenantId } : {}),
    ...(view.unfiled ? { unfiled: 'true' as const } : {}),
    ...(q ? { q } : {}),
  };
  const emails = useEmails(company.id, filter);
  const items = emails.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = Boolean(
    view.direction || view.siteId || view.unitId || view.tenantId || view.unfiled || q,
  );

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="font-serif text-[28px] leading-9">{title}</h2>
      <div className="flex flex-col gap-3 rounded-card border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Sens" className="flex rounded-full bg-secondary p-1">
            {DIRECTIONS.map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={view.direction === value}
                onClick={() => onViewChange({ ...view, direction: value })}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[13px] font-medium',
                  view.direction === value ? 'bg-card shadow-sm' : 'text-muted-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={Boolean(view.unfiled)}
            onClick={() => onViewChange({ ...view, unfiled: !view.unfiled || undefined })}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[13px] font-medium',
              view.unfiled ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground',
            )}
          >
            À ranger
          </button>
          <div className="relative ml-auto min-w-[200px] flex-1 sm:max-w-[260px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              aria-label="Rechercher un email"
              placeholder="Objet ou adresse"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
        <SelectField
          label="Locataire"
          value={view.tenantId ?? ''}
          onChange={(e) => onViewChange({ ...view, tenantId: e.target.value || undefined })}
        >
          <option value="">Tous les locataires</option>
          {tenants.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {fullName(t)}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="rounded-card border bg-card px-5 py-2">
        {emails.isError ? (
          <div className="py-4">
            <ErrorState error={emails.error} onRetry={() => void emails.refetch()} />
          </div>
        ) : !emails.data ? (
          <div className="py-4">
            <LoadingBlock lines={4} />
          </div>
        ) : items.length === 0 ? (
          <p className="py-6 text-[14px] leading-6 text-muted-foreground">
            {filtered
              ? 'Aucun email pour ces filtres.'
              : 'Aucun email pour l’instant. Les emails reçus sur l’adresse de la société et ceux envoyés aux locataires apparaîtront ici.'}
          </p>
        ) : (
          <table className="w-full table-fixed text-left">
            <thead>
              <tr className="border-b text-[12px] tracking-wide text-muted-foreground uppercase">
                <th className="w-[34%] py-3 font-medium">De · à</th>
                <th className="py-3 font-medium">Objet</th>
                <th className="hidden w-[24%] py-3 font-medium md:table-cell">Rangé dans</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <EmailRow key={e.id} email={e} onOpen={() => onOpen(e.id)} />
              ))}
            </tbody>
          </table>
        )}
        {emails.hasNextPage ? (
          <div className="flex justify-center border-t py-3">
            <Button
              variant="ghost"
              disabled={emails.isFetchingNextPage}
              onClick={() => void emails.fetchNextPage()}
            >
              {emails.isFetchingNextPage ? 'Chargement…' : 'Voir les emails plus anciens'}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function EmailRow({ email: e, onOpen }: { email: CompanyEmail; onOpen: () => void }) {
  const filed = filedIn(e);
  return (
    <tr className="cursor-pointer border-b last:border-b-0 hover:bg-muted/40" onClick={onOpen}>
      <td className="py-3 pr-3 align-top">
        <span className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-[12px] font-semibold">
            {correspondentInitials(e)}
          </span>
          <span className="flex min-w-0 flex-col">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
              className="truncate text-left text-[14px] leading-5 font-semibold hover:underline"
            >
              {correspondent(e)}
            </button>
            <span className="text-[12px] leading-4 text-muted-foreground">
              {e.direction === 'IN' ? 'Reçu' : 'Envoyé'} le {formatDate(e.receivedAt)}
            </span>
          </span>
        </span>
      </td>
      <td className="py-3 pr-3 align-top">
        <span className="block truncate text-[14px] leading-5">{e.subject}</span>
        <span className="block truncate text-[12px] leading-4 text-muted-foreground">
          {e.excerpt}
        </span>
        {e.attachmentCount > 0 ? (
          <span className="mt-1 flex items-center gap-1 text-[12px] leading-4 text-muted-foreground">
            <Paperclip className="size-3.5" strokeWidth={1.5} aria-hidden />
            {attachmentsLabel(e.attachmentCount)}
          </span>
        ) : null}
      </td>
      <td className="hidden py-3 align-top md:table-cell">
        {filed ? (
          <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md bg-secondary px-2 py-1 text-[12px] font-medium">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />
            {filed}
          </span>
        ) : (
          <span className="text-[12px] font-medium text-status-attente">À ranger</span>
        )}
      </td>
    </tr>
  );
}
