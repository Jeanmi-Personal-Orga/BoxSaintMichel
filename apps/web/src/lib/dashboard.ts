import type { Dashboard, DashboardTodo } from '@loumybox/shared';

const PARIS = 'Europe/Paris';
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « virement attendu », « chèque attendu »… (mode annoncé par le locataire). */
const EXPECTED: Record<'CHECK' | 'CASH' | 'TRANSFER' | 'DIRECT_DEBIT', string> = {
  TRANSFER: 'virement attendu',
  CHECK: 'chèque attendu',
  CASH: 'paiement en espèces attendu',
  DIRECT_DEBIT: 'prélèvement attendu',
};

/** « virement attendu depuis 12 jours ». */
export const expectedSince = (method: keyof typeof EXPECTED, days: number) =>
  `${EXPECTED[method]} depuis ${plural(days, 'jour', 'jours')}`;

/** « 1 demande · 1 visite à confirmer · 1 loyer en retard ». */
export function todoSummary(todo: DashboardTodo[]) {
  const n = (kind: DashboardTodo['kind']) => todo.filter((t) => t.kind === kind).length;
  const late = latePayments(todo);
  return [
    n('APPLICATION') && plural(n('APPLICATION'), 'demande', 'demandes'),
    n('VISIT') && plural(n('VISIT'), 'visite à confirmer', 'visites à confirmer'),
    late && plural(late, 'loyer en retard', 'loyers en retard'),
  ].filter(Boolean) as string[];
}

/** Échéances en retard (une ligne « à traiter » peut en regrouper plusieurs du même bail). */
export const latePayments = (todo: DashboardTodo[]) =>
  todo.reduce((sum, t) => sum + (t.kind === 'LATE_PAYMENT' ? t.payments : 0), 0);

const weekday = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: PARIS }).format(new Date(iso));
const hour = (iso: string) => {
  const [h, m] = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: PARIS,
  })
    .format(new Date(iso))
    .split(':');
  return `${Number(h)} h ${m}`;
};

/** « 10 h » ou « 10 h 30 » (charte éditoriale). */
export const shortHour = (iso: string) => hour(iso).replace(/ 00$/, '');
/** « 10 h 00 » : heure d'un évènement. */
export const eventHour = hour;

/** « Samedi 12 décembre » : en-tête d'un jour (date AAAA-MM-JJ). */
export function dayTitle(date: string) {
  const label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00.000Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * Phrase d'accueil : « Jeudi 10 décembre. 3 choses à traiter, dont 1 loyer en retard. Prochaine
 * visite samedi à 10 h au Box Saint-Michel. »
 */
export function headline(d: Dashboard) {
  const parts = [`${dayTitle(d.today)}.`];
  const total = d.todo.length;
  const lateRows = d.todo.filter((t) => t.kind === 'LATE_PAYMENT').length;
  const lateText = plural(latePayments(d.todo), 'loyer en retard', 'loyers en retard');
  if (total === 0) parts.push('Rien à traiter pour le moment.');
  else if (lateRows === total)
    parts.push(`${lateText.charAt(0).toUpperCase()}${lateText.slice(1)}.`);
  else {
    const things = plural(total, 'chose à traiter', 'choses à traiter');
    parts.push(lateRows > 0 ? `${things}, dont ${lateText}.` : `${things}.`);
  }
  const visit = d.next7Days.find((e) => e.kind === 'VISIT');
  if (visit?.kind === 'VISIT') {
    const when = visit.date === d.today ? 'aujourd’hui' : weekday(visit.startsAt);
    parts.push(`Prochaine visite ${when} à ${shortHour(visit.startsAt)} au ${visit.siteName}.`);
  }
  return parts.join(' ');
}

/** « Les Box du Moulin : 3 · Box Saint-Michel : 1 » : box libres par site. */
export const freeBySite = (sites: Dashboard['units']['freeBySite']) =>
  sites.map((s) => `${s.name} : ${s.free}`).join(' · ');

/** Pourcentage arrondi, 0 si le total est nul. */
export const percent = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

/**
 * Semaines du calendrier d'un mois (lundi en premier), avec les jours des mois voisins pour
 * compléter la première et la dernière semaine.
 */
export function monthGrid(month: string) {
  const [y, m] = month.split('-').map(Number);
  const first = Date.UTC(y!, m! - 1, 1);
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  const weeks: { date: string; day: number; inMonth: boolean }[][] = [];
  for (let i = 0; i < cells; i++) {
    const d = new Date(first + (i - lead) * 86_400_000);
    const date = d.toISOString().slice(0, 10);
    if (i % 7 === 0) weeks.push([]);
    weeks.at(-1)!.push({ date, day: d.getUTCDate(), inMonth: date.startsWith(month) });
  }
  return weeks;
}
