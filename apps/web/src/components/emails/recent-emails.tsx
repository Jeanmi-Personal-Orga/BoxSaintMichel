'use client';

import Link from 'next/link';
import { Section } from '@/components/app/section';
import { ErrorState } from '@/components/app/states';
import { attachmentsLabel, correspondent } from '@/lib/emails';
import { formatDate } from '@/lib/format';
import { useEmails, type EmailFilter } from '@/lib/queries';

const SHOWN = 3;

/**
 * Derniers emails d'un box ou d'un locataire, sur sa fiche (E2) : reçus et envoyés, chacun
 * ouvert dans « Documents et emails ». Propriétaire et gestionnaire seulement.
 */
export function RecentEmails({
  companyId,
  filter,
  allHref,
  empty,
}: {
  companyId: string;
  filter: EmailFilter;
  /** Page « Documents et emails » déjà filtrée, sans `email=`. */
  allHref: string;
  empty: string;
}) {
  const query = useEmails(companyId, filter);
  const emails = query.data?.pages.flatMap((p) => p.items) ?? [];
  const more = emails.length > SHOWN || Boolean(query.data?.pages.at(-1)?.nextCursor);

  return (
    <Section
      title="Emails"
      action={
        emails.length > 0 ? (
          <Link href={allHref} className="text-[13px] font-semibold text-primary hover:underline">
            {more ? 'Voir tous les emails' : 'Ouvrir'}
          </Link>
        ) : null
      }
    >
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : emails.length === 0 ? (
        <p className="rounded-card border bg-card px-4 py-3 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col rounded-card border bg-card px-4">
          {emails.slice(0, SHOWN).map((e) => (
            <li key={e.id} className="border-b last:border-b-0">
              <Link
                href={`${allHref}&email=${e.id}`}
                className="flex flex-col gap-0.5 py-3 outline-none focus-visible:underline"
              >
                <span className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
                  <span className="truncate font-semibold">{correspondent(e)}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {e.direction === 'IN' ? 'Reçu' : 'Envoyé'} le {formatDate(e.receivedAt)}
                  </span>
                </span>
                <span className="truncate text-[15px] leading-6">{e.subject}</span>
                {e.attachmentCount > 0 ? (
                  <span className="text-[12px] leading-4 text-muted-foreground">
                    {attachmentsLabel(e.attachmentCount)}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
