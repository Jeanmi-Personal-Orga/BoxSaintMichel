'use client';

import type { CalendarKind, Dashboard, DashboardEvent, DashboardTodo } from '@loumybox/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { StatusBadge, type StatusTone } from '@/components/app/status-badge';
import { cn } from 'cn';
import {
  dayTitle,
  eventHour,
  expectedSince,
  freeBySite,
  monthGrid,
  percent,
  todoSummary,
} from '@/lib/dashboard';
import { formatCents, formatMonth, formatShortDate, monthTitle, shiftMonth } from '@/lib/format';
import { fullName } from '@/lib/labels';

const card = 'rounded-card border bg-card';
const focusRing =
  'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-offset-0';
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const initials = (p: { firstName: string; lastName: string }) =>
  `${p.firstName.charAt(0)}${p.lastName.charAt(0)}`.toUpperCase();
const monthOfDay = (iso: string) => iso.slice(0, 7);

/** Barre de progression de la charte (piste grise, remplissage de la couleur du statut). */
function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-border" aria-hidden>
      <div
        className={cn('h-2 rounded-full', className)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function Kpi({
  href,
  label,
  value,
  unit,
  bar,
  detail,
}: {
  href: string;
  label: string;
  value: string;
  unit?: string;
  bar?: ReactNode;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        card,
        focusRing,
        'flex min-w-0 flex-col gap-1.5 p-4 transition-colors hover:border-primary/40 md:p-5',
      )}
    >
      <span className="text-[13px] leading-5 font-medium text-muted-foreground">{label}</span>
      <span className="flex items-baseline gap-1.5">
        <span className="tabular text-[28px] leading-9 font-semibold md:text-[36px] md:leading-[44px]">
          {value}
        </span>
        {unit ? <span className="text-[15px] leading-6 text-muted-foreground">{unit}</span> : null}
      </span>
      {bar}
      <span className="text-[12px] leading-4 text-muted-foreground">{detail}</span>
    </Link>
  );
}

/** Les quatre indicateurs ; chacun mène à la liste correspondante. */
export function Indicators({ data, base }: { data: Dashboard; base: string }) {
  const { units, rents, todo } = data;
  const summary = todoSummary(todo);
  const month = formatMonth(`${data.rentMonth}-01T00:00:00.000Z`).split(' ')[0];
  const occupied = percent(units.OCCUPIED, units.total);
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      <a
        href="#a-traiter"
        className={cn(
          focusRing,
          'flex min-w-0 flex-col gap-1.5 rounded-card bg-primary p-4 text-primary-foreground md:p-5',
        )}
      >
        <span className="text-[13px] leading-5 font-medium">À traiter</span>
        <span className="flex items-baseline gap-1.5">
          <span className="tabular text-[28px] leading-9 font-semibold md:text-[36px] md:leading-[44px]">
            {todo.length}
          </span>
          <span className="text-[15px] leading-6">{todo.length > 1 ? 'choses' : 'chose'}</span>
        </span>
        <span className="text-[12px] leading-4">
          {summary.length ? summary.join(' · ') : 'Tout est à jour.'}
        </span>
      </a>
      <Kpi
        href={`${base}/sites`}
        label="Box occupés"
        value={String(units.OCCUPIED)}
        unit={`/ ${units.total}`}
        bar={<Bar value={occupied} className="bg-primary" />}
        detail={`${occupied} % d’occupation sur ${plural(units.sites, 'site', 'sites')}`}
      />
      <Kpi
        href={`${base}/paiements?mois=${data.rentMonth}${allSuffix(data)}`}
        label={`Loyers de ${month}`}
        value={formatCents(rents.paidCents)}
        bar={
          <Bar value={percent(rents.paidCents, rents.expectedCents)} className="bg-status-libre" />
        }
        detail={`sur ${formatCents(rents.expectedCents)} attendus`}
      />
      <Kpi
        href={`${base}/sites`}
        label="Box libres"
        value={String(units.FREE)}
        detail={units.FREE ? freeBySite(units.freeBySite) : 'Aucun box libre.'}
      />
    </div>
  );
}

/** Vue « Toutes les sociétés » (W21) : les liens vers le suivi la gardent. */
const allSuffix = (data: Dashboard) => (data.companies ? '&societes=toutes' : '');

/** « Où en sont les loyers » : quatre lignes, chacune vers le suivi filtré. */
export function RentsCard({ data, base }: { data: Dashboard; base: string }) {
  const { rentMonth } = data;
  // Vue « Toutes les sociétés » (W21) : un onglet par société, comme la maquette.
  const [tab, setTab] = useState('ALL');
  const selected = data.companies?.find((c) => c.id === tab);
  const rents = selected?.rents ?? data.rents;
  const month = formatMonth(`${rentMonth}-01T00:00:00.000Z`).split(' ')[0];
  const link = (statut?: string) =>
    selected
      ? `/gestion/${selected.id}/paiements?mois=${rentMonth}${statut ? `&statut=${statut}` : ''}`
      : `${base}/paiements?mois=${rentMonth}${statut ? `&statut=${statut}` : ''}${allSuffix(data)}`;
  const rows = [
    { label: 'Payé', bucket: rents.paid, color: 'bg-status-libre', statut: 'paye' },
    { label: 'En attente', bucket: rents.waiting, color: 'bg-status-attente', statut: 'attente' },
    { label: 'En retard', bucket: rents.late, color: 'bg-status-impaye', statut: 'retard' },
    { label: 'À venir', bucket: rents.upcoming, color: 'bg-status-occupe', statut: 'attente' },
  ];
  return (
    <section className={cn(card, 'flex flex-col gap-5 p-5 md:p-6')} aria-labelledby="loyers">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 id="loyers" className="text-[18px] leading-7 font-semibold">
          Où en sont les loyers de {month}
        </h2>
        {data.companies && data.companies.length > 1 ? (
          <Pills
            label="Société"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'ALL', label: 'Toutes les sociétés' },
              ...data.companies.map((c) => ({ value: c.id, label: c.name })),
            ]}
            className="self-start overflow-x-auto"
          />
        ) : null}
      </div>
      {rents.expectedCents === 0 ? (
        <p className="text-muted-foreground">Aucun loyer attendu ce mois-ci.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.label}>
              <Link
                href={link(r.statut)}
                className={cn(
                  focusRing,
                  '-mx-2 grid grid-cols-[96px_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted md:grid-cols-[120px_1fr_110px] md:gap-4',
                )}
              >
                <span className="text-[14px] leading-5 text-muted-foreground">{r.label}</span>
                <Bar value={percent(r.bucket.cents, rents.expectedCents)} className={r.color} />
                <span className="tabular text-right text-[14px] leading-5 font-medium">
                  {r.bucket.count ? `${r.bucket.count} · ${formatCents(r.bucket.cents)}` : '0'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <p className="flex-1 text-[12px] leading-4 text-muted-foreground">
          La quittance part dès que le paiement est confirmé.
        </p>
        <Link
          href={link()}
          className="text-[13px] leading-5 font-semibold text-primary underline-offset-4 hover:underline"
        >
          Voir le suivi des paiements
        </Link>
      </div>
    </section>
  );
}

type TodoTab = 'ALL' | 'REQUESTS' | 'RENTS';
const TODO_TABS: { value: TodoTab; label: string }[] = [
  { value: 'ALL', label: 'Tout' },
  { value: 'REQUESTS', label: 'Demandes' },
  { value: 'RENTS', label: 'Loyers' },
];

/** Onglets en pilule de la maquette (fond de page, onglet actif bleu nuit). */
function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex gap-0.5 rounded-full bg-background p-1', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            focusRing,
            'flex-1 rounded-full px-3.5 py-1.5 text-[13px] leading-5 font-medium whitespace-nowrap',
            value === o.value
              ? 'bg-foreground text-background'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const VISIT_STATUS = {
  TO_CONFIRM: 'à confirmer',
  CONFIRMED: 'confirmée',
  RESCHEDULED: 'autre créneau proposé',
} as const;

function TodoRow({ item }: { item: DashboardTodo }) {
  let who: { firstName: string; lastName: string };
  let title: string;
  let detail: string;
  let badge: { tone: StatusTone; label: string };
  let action: string | null;
  let href: string | null;
  if (item.kind === 'LATE_PAYMENT') {
    who = item.tenant;
    title = `${fullName(item.tenant)} · Box ${item.unit.reference}`;
    const count = item.payments > 1 ? ` · ${item.payments} loyers` : '';
    detail = `${formatCents(item.remainingCents)}${count} · ${expectedSince(item.method, item.daysLate)} · ${item.siteName}`;
    badge = { tone: 'impaye', label: `En retard · ${item.daysLate} j` };
    action = 'Relancer';
    href = `/gestion/${item.companyId}/paiements?mois=${monthOfDay(item.dueDate)}&paiement=${item.id}`;
  } else if (item.kind === 'APPLICATION') {
    who = item.tenant;
    title = `${fullName(item.tenant)} · Box ${item.unit.reference}`;
    const area = item.unit.areaM2 ? ` · ${String(item.unit.areaM2).replace('.', ',')} m²` : '';
    detail = `Demande de location · ${item.siteName}${area} · ${formatCents(item.unit.monthlyRentCents)} par mois`;
    badge = item.documentsToReview
      ? { tone: 'attente', label: 'Pièces à vérifier' }
      : { tone: 'attente', label: 'Nouvelle demande' };
    action = 'Examiner';
    href = `/gestion/${item.companyId}/demandes?demande=${item.id}`;
  } else {
    who = item.visitor;
    title = `${fullName(item.visitor)}${item.unit ? ` · Box ${item.unit.reference}` : ''}`;
    detail = `Visite demandée ${dayTitle(item.startsAt.slice(0, 10)).toLowerCase()} à ${eventHour(item.startsAt)} · ${item.siteName}`;
    badge = { tone: 'attente', label: 'À confirmer' };
    action = 'Confirmer';
    href = `/gestion/${item.companyId}/demandes?onglet=visites&visite=${item.id}`;
  }
  const body = (
    <>
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-[13px] leading-5 font-semibold"
      >
        {initials(who)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] leading-[22px] font-semibold md:truncate">{title}</span>
        <span className="text-[13px] leading-5 text-muted-foreground">{detail}</span>
        {/* Téléphone : statut et action sous le texte, pour laisser la place au nom. */}
        <span className="mt-1.5 flex items-center justify-between gap-3 md:hidden">
          <StatusBadge tone={badge.tone} className="rounded-full">
            {badge.label}
          </StatusBadge>
          {action ? (
            <span className="text-[13px] leading-5 font-semibold text-primary">{action}</span>
          ) : null}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-4 md:flex">
        <StatusBadge tone={badge.tone} className="rounded-full">
          {badge.label}
        </StatusBadge>
        {action ? (
          <span className="text-[13px] leading-5 font-semibold text-primary">{action}</span>
        ) : null}
      </span>
    </>
  );
  const row = 'flex items-start gap-3.5 rounded-xl md:items-center bg-background py-3 pr-4 pl-3';
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(row, focusRing, 'hover:bg-sand-soft')}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** « À traiter », du plus urgent au moins urgent. */
export function TodoCard({ data }: { data: Dashboard }) {
  const [tab, setTab] = useState<TodoTab>('ALL');
  const shown = data.todo.filter(
    (t) =>
      tab === 'ALL' || (tab === 'RENTS' ? t.kind === 'LATE_PAYMENT' : t.kind !== 'LATE_PAYMENT'),
  );
  return (
    <section
      id="a-traiter"
      className={cn(card, 'flex scroll-mt-24 flex-col gap-4 p-5 md:p-6')}
      aria-labelledby="a-traiter-titre"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 id="a-traiter-titre" className="text-[18px] leading-7 font-semibold">
            À traiter
          </h2>
          <p className="text-[13px] leading-5 text-muted-foreground">
            Du plus urgent au moins urgent.
          </p>
        </div>
        <Pills
          value={tab}
          options={TODO_TABS}
          onChange={setTab}
          label="Filtrer"
          className="self-start md:self-auto"
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">
          {tab === 'RENTS'
            ? 'Aucun loyer en retard.'
            : tab === 'REQUESTS'
              ? 'Aucune demande en attente.'
              : 'Rien à traiter. Tout est à jour.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((t) => (
            <TodoRow key={`${t.kind}-${t.id}`} item={t} />
          ))}
        </ul>
      )}
    </section>
  );
}

const DOT: Record<CalendarKind, string> = {
  DUE: 'bg-primary',
  VISIT: 'bg-status-attente',
  REMINDER: 'bg-status-impaye',
  LEASE_END: 'bg-muted-foreground',
};
const KIND_LABEL: Record<CalendarKind, string> = {
  DUE: 'Échéance de loyer',
  VISIT: 'Visite',
  REMINDER: 'Relance',
  LEASE_END: 'Fin de bail',
};
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Calendrier du mois : échéances, visites, relances et fins de bail. */
export function CalendarCard({
  data,
  month,
  onMonth,
}: {
  data: Dashboard;
  month: string;
  onMonth: (m: string) => void;
}) {
  const [view, setView] = useState<'MONTH' | 'WEEK'>('MONTH');
  const kinds = new Map(data.calendar.days.map((d) => [d.date, d.kinds]));
  const weeks = monthGrid(month);
  // Semaine : celle d'aujourd'hui dans le mois en cours, sinon la première du mois.
  const shown =
    view === 'MONTH'
      ? weeks
      : [weeks.find((w) => w.some((d) => d.date === data.today)) ?? weeks[0]!];
  const navButton = cn(
    focusRing,
    'flex size-8 items-center justify-center rounded-full bg-background hover:bg-sand-soft',
  );
  return (
    <section className={cn(card, 'flex flex-col gap-4 p-5 md:p-6')} aria-label="Calendrier">
      <div className="flex items-center">
        <button
          type="button"
          className={navButton}
          onClick={() => onMonth(shiftMonth(month, -1))}
          aria-label="Mois précédent"
        >
          <ChevronLeft className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
        <p className="flex-1 text-center text-[16px] leading-6 font-semibold" aria-live="polite">
          {monthTitle(month)}
        </p>
        <button
          type="button"
          className={navButton}
          onClick={() => onMonth(shiftMonth(month, 1))}
          aria-label="Mois suivant"
        >
          <ChevronRight className="size-4" strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <Pills
        value={view}
        onChange={setView}
        label="Affichage"
        options={[
          { value: 'MONTH', label: 'Mois' },
          { value: 'WEEK', label: 'Semaine' },
        ]}
      />
      <table className="w-full table-fixed border-separate border-spacing-y-0.5">
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th
                key={i}
                scope="col"
                className="pb-1.5 text-[11px] leading-4 font-medium text-muted-foreground"
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((week) => (
            <tr key={week[0]!.date}>
              {week.map((d) => {
                const marks = kinds.get(d.date) ?? [];
                const today = d.date === data.today;
                return (
                  <td key={d.date} className="p-0">
                    <div
                      className={cn(
                        'flex h-11 flex-col items-center gap-[3px] rounded-xl pt-[7px] pb-1.5',
                        today && 'bg-foreground text-background',
                      )}
                      title={marks.map((k) => KIND_LABEL[k]).join(', ') || undefined}
                    >
                      <span
                        className={cn(
                          'tabular text-[13px] leading-[18px]',
                          today ? 'font-semibold' : !d.inMonth && 'text-muted-foreground',
                        )}
                        aria-current={today ? 'date' : undefined}
                      >
                        {d.day}
                      </span>
                      <span className="flex h-[5px] gap-0.5">
                        {marks.map((k) => (
                          <span
                            key={k}
                            className={cn(
                              'size-[5px] rounded-full',
                              today ? 'bg-background' : DOT[k],
                            )}
                          />
                        ))}
                      </span>
                      {marks.length ? (
                        <span className="sr-only">
                          {marks.map((k) => KIND_LABEL[k]).join(', ')}
                        </span>
                      ) : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="h-px bg-border" />
      <ul className="flex flex-wrap gap-x-3.5 gap-y-2">
        {(Object.keys(KIND_LABEL) as CalendarKind[]).map((k) => (
          <li
            key={k}
            className="flex items-center gap-1.5 text-[12px] leading-4 text-muted-foreground"
          >
            <span aria-hidden className={cn('size-[7px] rounded-full', DOT[k])} />
            {KIND_LABEL[k]}
          </li>
        ))}
      </ul>
    </section>
  );
}

const TAG: Record<'REMINDER' | DashboardEvent['kind'], { label: string; className: string }> = {
  REMINDER: { label: 'Relance', className: 'bg-status-impaye-soft text-status-impaye' },
  VISIT: { label: 'Visite', className: 'bg-status-attente-soft text-status-attente' },
  DUE: { label: 'Échéance', className: 'bg-primary/10 text-primary' },
  LEASE_END: { label: 'Fin de bail', className: 'bg-status-occupe-soft text-muted-foreground' },
};

function EventCard({
  tag,
  title,
  detail,
  href,
}: {
  tag: keyof typeof TAG;
  title: string;
  detail: string;
  href?: string;
}) {
  const body = (
    <>
      <span
        className={cn(
          'rounded-full px-2 py-0.5 text-[11px] leading-4 font-medium',
          TAG[tag].className,
        )}
      >
        {TAG[tag].label}
      </span>
      <span className="text-[14px] leading-5 font-semibold">{title}</span>
      <span className="text-[12px] leading-4 text-muted-foreground">{detail}</span>
    </>
  );
  const box = 'flex flex-col items-start gap-1 rounded-xl bg-background px-3.5 py-3';
  return href ? (
    <Link href={href} className={cn(box, focusRing, 'hover:bg-sand-soft')}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** « Les sept prochains jours » : retards à relancer, puis jour par jour. */
export function NextDaysCard({ data, base }: { data: Dashboard; base: string }) {
  const late = data.todo.filter((t) => t.kind === 'LATE_PAYMENT').slice(0, 3);
  const days = new Map<string, DashboardEvent[]>();
  for (const e of data.next7Days) days.set(e.date, [...(days.get(e.date) ?? []), e]);
  const event = (e: DashboardEvent) => {
    if (e.kind === 'VISIT') {
      const where = [e.unit && `Box ${e.unit.reference}`, e.siteName].filter(Boolean).join(' · ');
      return (
        <EventCard
          key={`v-${e.id}`}
          tag="VISIT"
          title={`Visite de ${fullName(e.visitor)}`}
          detail={`${eventHour(e.startsAt)} · ${where} · ${VISIT_STATUS[e.status]}`}
          href={`/gestion/${e.companyId}/demandes?onglet=visites&visite=${e.id}`}
        />
      );
    }
    if (e.kind === 'DUE') {
      return (
        <EventCard
          key={`d-${e.date}`}
          tag="DUE"
          title={plural(e.count, 'loyer attendu', 'loyers attendus')}
          detail={`${formatCents(e.remainingCents)} à recevoir`}
          href={`${base}/paiements?mois=${monthOfDay(e.date)}&statut=attente${allSuffix(data)}`}
        />
      );
    }
    return (
      <EventCard
        key={`l-${e.id}`}
        tag="LEASE_END"
        title={`Fin du bail de ${fullName(e.tenant)}`}
        detail={`Box ${e.unit.reference} · le ${formatShortDate(`${e.date}T00:00:00.000Z`)}`}
        href={`/gestion/${e.companyId}/locataires/${e.tenant.id}`}
      />
    );
  };
  return (
    <section className={cn(card, 'flex flex-col gap-3 p-5 md:p-6')} aria-labelledby="sept-jours">
      <h2 id="sept-jours" className="text-[18px] leading-7 font-semibold">
        Les sept prochains jours
      </h2>
      {late.length === 0 && days.size === 0 ? (
        <p className="text-muted-foreground">Rien de prévu cette semaine.</p>
      ) : null}
      {late.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-[12px] leading-4 font-semibold text-status-impaye">En retard</h3>
          {late.map(
            (t) =>
              t.kind === 'LATE_PAYMENT' && (
                <EventCard
                  key={t.id}
                  tag="REMINDER"
                  title={`Relancer ${fullName(t.tenant)}`}
                  detail={`Box ${t.unit.reference} · ${formatCents(t.remainingCents)}${t.payments > 1 ? ` · ${t.payments} loyers` : ''} · ${expectedSince(t.method, t.daysLate)}`}
                  href={`/gestion/${t.companyId}/paiements?mois=${monthOfDay(t.dueDate)}&paiement=${t.id}`}
                />
              ),
          )}
        </div>
      ) : null}
      {[...days].map(([date, events]) => (
        <div key={date} className="flex flex-col gap-2">
          <h3 className="text-[12px] leading-4 font-semibold text-muted-foreground">
            {date === data.today ? 'Aujourd’hui' : dayTitle(date)}
          </h3>
          {events.map(event)}
        </div>
      ))}
    </section>
  );
}
