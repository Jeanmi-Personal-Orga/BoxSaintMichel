'use client';

import { Copy, Mail, PenLine } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState, LoadingBlock } from '@/components/app/states';
import { ComposeDialog } from '@/components/emails/compose-dialog';
import { EmailSheet } from '@/components/emails/email-sheet';
import { type EmailView, EmailsPanel } from '@/components/emails/emails-panel';
import { type Folder, VaultCard } from '@/components/emails/vault-card';
import { Button } from '@/components/ui/button';
import { vaultLine } from '@/lib/emails';
import { useVault } from '@/lib/queries';
import { canEdit, useCompany } from '@/lib/session';

/**
 * « Documents et emails » (maquette « Web / Navigation / 02 ») : adresse dédiée de la société,
 * coffre-fort par site et box, emails reçus et envoyés, filtrables par box et locataire (W12).
 * Les filtres sont dans l'adresse : `?box=`, `?site=`, `?locataire=`, `?sens=`, `?ranger=1`,
 * `?email=`.
 */
export default function Page() {
  return (
    <Suspense>
      <DocumentsAndEmails />
    </Suspense>
  );
}

function DocumentsAndEmails() {
  const { company } = useCompany();
  const manages = canEdit(company);
  const vault = useVault(company.id);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [composing, setComposing] = useState(false);

  const folder: Folder = params.get('box')
    ? { kind: 'unit', id: params.get('box')! }
    : params.get('site')
      ? { kind: 'site', id: params.get('site')! }
      : { kind: 'company' };
  const sens = params.get('sens');
  const view: EmailView = {
    ...(sens === 'recus' ? { direction: 'IN' } : sens === 'envoyes' ? { direction: 'OUT' } : {}),
    ...(folder.kind === 'unit' ? { unitId: folder.id } : {}),
    ...(folder.kind === 'site' ? { siteId: folder.id } : {}),
    ...(params.get('locataire') ? { tenantId: params.get('locataire')! } : {}),
    ...(params.get('ranger') ? { unfiled: true } : {}),
  };
  const emailId = params.get('email');

  function go(next: Record<string, string | undefined>) {
    const query = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const selectFolder = (f: Folder) =>
    go({
      box: f.kind === 'unit' ? f.id : undefined,
      site: f.kind === 'site' ? f.id : undefined,
      email: undefined,
    });
  const changeView = (v: EmailView) =>
    go({
      sens: v.direction === 'IN' ? 'recus' : v.direction === 'OUT' ? 'envoyes' : undefined,
      locataire: v.tenantId,
      ranger: v.unfiled ? '1' : undefined,
    });

  const site =
    folder.kind === 'site' ? vault.data?.sites.find((s) => s.id === folder.id) : undefined;
  const unit =
    folder.kind === 'unit'
      ? vault.data?.sites.flatMap((s) => s.units).find((u) => u.id === folder.id)
      : undefined;
  const title = unit
    ? `Emails du box ${unit.reference}`
    : site
      ? `Emails · ${site.name}`
      : 'Emails';

  return (
    <>
      <PageHeader
        title="Documents et emails"
        description={`${company.name} · tout est rangé par société, site et box`}
        action={
          manages ? (
            <Button onClick={() => setComposing(true)}>
              <PenLine aria-hidden strokeWidth={1.5} />
              Écrire à un locataire
            </Button>
          ) : null
        }
      />

      {vault.isError ? (
        <ErrorState error={vault.error} onRetry={() => void vault.refetch()} />
      ) : !vault.data ? (
        <LoadingBlock lines={6} />
      ) : (
        <>
          {vault.data.inboundEmail ? <InboundBanner address={vault.data.inboundEmail} /> : null}
          {manages && vault.data.unfiledEmails > 0 && !view.unfiled ? (
            <p className="text-[13px] leading-5">
              {vault.data.unfiledEmails === 1
                ? '1 email reçu n’a pas trouvé sa place.'
                : `${vault.data.unfiledEmails} emails reçus n’ont pas trouvé leur place.`}{' '}
              <button
                type="button"
                className="font-semibold text-primary hover:underline"
                onClick={() => go({ ranger: '1', box: undefined, site: undefined })}
              >
                Les ranger
              </button>
            </p>
          ) : null}
          <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
            <VaultCard
              companyName={company.name}
              vault={vault.data}
              showEmails={manages}
              current={folder}
              onSelect={selectFolder}
            />
            <div className="flex min-w-0 flex-col gap-4">
              {unit ? (
                <FolderNote
                  text={`Box ${unit.reference}${unit.tenantName ? ` · ${unit.tenantName}` : ''} : ${vaultLine(unit.documents, null)}.`}
                  href={`/gestion/${company.id}/box/${unit.id}`}
                  link="Ouvrir la fiche du box"
                />
              ) : site ? (
                <FolderNote
                  text={`${site.name} : ${site.units.length} box, ${vaultLine(site.documents, null).toLowerCase()} du site.`}
                  href={`/gestion/${company.id}/sites/${site.id}`}
                  link="Ouvrir le site"
                />
              ) : null}
              {manages ? (
                <EmailsPanel
                  title={title}
                  view={view}
                  onViewChange={changeView}
                  onOpen={(id) => go({ email: id })}
                />
              ) : (
                <p className="rounded-card border bg-card p-5 text-[14px] leading-6 text-muted-foreground">
                  Les emails sont réservés au propriétaire et aux gestionnaires de la société.
                </p>
              )}
            </div>
          </div>
        </>
      )}

      {manages ? (
        <>
          <EmailSheet
            emailId={emailId}
            onOpenChange={(open) => (open ? undefined : go({ email: undefined }))}
            onOpenEmail={(id) => go({ email: id })}
          />
          <ComposeDialog
            open={composing}
            onOpenChange={setComposing}
            tenantId={view.tenantId}
            onSent={(email) => go({ email: email.id })}
          />
        </>
      ) : null}
    </>
  );
}

/** Adresse dédiée : tout ce qui y arrive est rangé ici. */
function InboundBanner({ address }: { address: string }) {
  return (
    <div className="flex items-center gap-4 rounded-card bg-status-attente-soft px-5 py-4">
      <Mail className="size-5 shrink-0" strokeWidth={1.5} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] leading-5 font-semibold">{address}</span>
        <span className="text-[12px] leading-4 text-muted-foreground">
          Transférez ou donnez cette adresse : chaque email reçu est rangé dans le bon box.
        </span>
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          void navigator.clipboard
            .writeText(address)
            .then(() => toast.success('Adresse copiée.'))
            .catch(() => toast.error('Copie impossible : sélectionnez l’adresse.'))
        }
      >
        <Copy aria-hidden strokeWidth={1.5} />
        Copier
      </Button>
    </div>
  );
}

function FolderNote({ text, href, link }: { text: string; href: string; link: string }) {
  return (
    <p className="flex flex-wrap items-center justify-between gap-2 rounded-card border bg-card px-5 py-3 text-[13px] leading-5">
      <span>{text}</span>
      <Link href={href} className="font-semibold text-primary hover:underline">
        {link}
      </Link>
    </p>
  );
}
