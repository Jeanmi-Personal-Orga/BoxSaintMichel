'use client';

import type { Vault } from '@loumybox/shared';
import { Box, Building2, ChevronRight, Warehouse } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { vaultLine } from '@/lib/emails';
import { cn } from 'cn';

export type Folder =
  { kind: 'company' } | { kind: 'site'; id: string } | { kind: 'unit'; id: string };

/** « Coffre-fort » (maquette « Navigation / 02 ») : la société, ses sites et leurs box. */
export function VaultCard({
  companyName,
  vault,
  showEmails,
  current,
  onSelect,
}: {
  companyName: string;
  vault: Vault;
  showEmails: boolean;
  current: Folder;
  onSelect: (folder: Folder) => void;
}) {
  const emails = (n: number) => (showEmails ? n : null);
  return (
    <section className="flex flex-col gap-2 rounded-card border bg-card p-5">
      <h2 className="border-b pb-3 font-serif text-[28px] leading-9">Coffre-fort</h2>
      <ul className="flex flex-col">
        <Row
          icon={<Building2 className="size-5" strokeWidth={1.5} aria-hidden />}
          title={companyName}
          detail={
            vault.company.documents === 0
              ? 'Tous les emails et documents'
              : `Tous les emails · ${vaultLine(vault.company.documents, null)} de la société`
          }
          active={current.kind === 'company'}
          onClick={() => onSelect({ kind: 'company' })}
        />
        {vault.sites.map((site) => (
          <Fragment key={site.id}>
            <Row
              indent={1}
              icon={<Warehouse className="size-5" strokeWidth={1.5} aria-hidden />}
              title={site.name}
              detail={vaultLine(site.documents, emails(site.emails))}
              active={current.kind === 'site' && current.id === site.id}
              onClick={() => onSelect({ kind: 'site', id: site.id })}
            />
            {site.units.map((u) => (
              <Row
                key={u.id}
                indent={2}
                icon={<Box className="size-5" strokeWidth={1.5} aria-hidden />}
                title={`Box ${u.reference} · ${u.tenantName ?? (u.status === 'FREE' ? 'libre' : 'en attente')}`}
                detail={vaultLine(u.documents, emails(u.emails))}
                active={current.kind === 'unit' && current.id === u.id}
                onClick={() => onSelect({ kind: 'unit', id: u.id })}
              />
            ))}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}

function Row({
  icon,
  title,
  detail,
  active,
  indent = 0,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  active: boolean;
  indent?: 0 | 1 | 2;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-current={active ? 'true' : undefined}
        onClick={onClick}
        className={cn(
          'flex w-full items-center gap-3 border-b py-3 pr-2 text-left last:border-b-0 hover:bg-muted/40',
          indent === 1 && 'pl-4',
          indent === 2 && 'pl-8',
          active && 'bg-secondary/60',
        )}
      >
        <span className="text-muted-foreground">{icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[14px] leading-5 font-semibold">{title}</span>
          <span className="truncate text-[12px] leading-4 text-muted-foreground">{detail}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </li>
  );
}
