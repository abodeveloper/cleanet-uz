import { formatPhoneOrDash } from '@/lib/phone';
import { formatDurationMinutes } from '@/lib/stage-duration';
import type { InboxTeam, InboxTeamLine, ReplyTimes, TodoLead } from '../types/order-request.types';

type T = (k: string, p?: Record<string, string | number>) => string;
const K = 'orderRequests.overview';

/** Shuncha vaqt tizimga kirmagan odamning mijozlari boshqaga berilsin. */
export const AWAY_MINUTES = 60;
/** Uzun ro'yxat gapni cho'zmasin: uch ism, qolgani son bilan. */
const NAMES_MAX = 3;

const minutesSince = (iso: string, now: number) => Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));

export function todoName(l: Pick<TodoLead, 'name' | 'username' | 'phone'>, t: T): string {
  if (l.name) return l.name;
  if (l.username) return `@${l.username}`;
  return l.phone ? formatPhoneOrDash(l.phone) : t('orderRequests.inbox.guest');
}

/**
 * Kechikkanmi: yozib kutayotgan — javob muddati o'tgan (muddat o'chiq bo'lsa hukm
 * yo'q), qo'ng'iroq — va'da qilingan vaqt o'tgan.
 */
export const isLate = (l: Pick<TodoLead, 'kind' | 'warnAt' | 'replyBy'>, now: number): boolean =>
  l.kind === 'due' || waitTone(l, now) === 'late';

export const lateCount = (line: Pick<InboxTeamLine, 'leads'>, now: number) =>
  line.leads.filter((l) => isLate(l, now)).length;

/** Kutish rangi — ro'yxat, bosh sahifa va «Bosqichlar» da bitta: paytlar serverdan. */
export function waitTone({ warnAt, replyBy }: ReplyTimes, now: number): 'late' | 'soon' | 'ok' {
  if (replyBy && now >= Date.parse(replyBy)) return 'late';
  return warnAt && now >= Date.parse(warnAt) ? 'soon' : 'ok';
}

/** Muddat tugashiga necha daqiqa qoldi (kamida 1). */
export const minutesLeft = (replyBy: string | null, now: number) =>
  replyBy ? Math.max(1, Math.round((Date.parse(replyBy) - now) / 60_000)) : 1;

export type LeadDecision = {
  key: string;
  icon: 'person' | 'clock' | 'phone';
  tone: 'danger' | 'warning';
  title: string;
  detail: string;
  /** `assign` — shu murojaatlarni boshqa xodimga berish; `to` — ro'yxatni ochish. */
  action: { label: string; to: string } | { label: string; assign: string[]; owner: string | null };
};

/**
 * «Qaror kerak» — rahbar hozir nima qilishi mumkin. Tartib: hech kim olmagan
 * mijozlar, tizimda yo'q xodimning mijozlari, keyin ishda o'tirib kechiktirganlar.
 * O'z vaqtida ishlayotgan xodim bu yerga chiqmaydi: bu nazorat, ro'yxat emas.
 */
export function leadDecisions(
  team: InboxTeam,
  now: number,
  opts: { canAssign: boolean; date: (iso: string) => string },
  t: T,
): LeadDecision[] {
  // «Kutyapti: Gulnora 2 soat, Malika 37 daqiqa va yana 4 ta mijoz.» — fe'l bir marta.
  const people = (kind: TodoLead['kind'], leads: TodoLead[]) => {
    const list = leads.filter((l) => l.kind === kind);
    if (!list.length) return null;
    const names = list
      .slice(0, NAMES_MAX)
      .map(
        (l) =>
          // Qavssiz raqam bilan vaqt qo'shilib ketardi: «+998 90 700 00 28 28 daqiqa».
          `${todoName(l, t)} (${
            kind === 'due'
              ? opts.date(l.since)
              : formatDurationMinutes(roughMinutes(minutesSince(l.since, now)), t)
          })`,
      )
      .join(', ');
    const rest = list.length - NAMES_MAX;
    return t(`${K}.who.${kind}`, {
      names: rest > 0 ? `${names} ${t(`${K}.who.more`, { count: rest })}` : names,
    });
  };
  const detail = (leads: TodoLead[]) =>
    [people('waiting', leads), people('due', leads)].filter(Boolean).join(' ');
  const list = (owner: string | null) =>
    owner ? `/order-requests?scope=all&owner=${owner}` : '/order-requests?scope=unowned';
  const give = (leads: TodoLead[], owner: string | null, label: string): LeadDecision['action'] =>
    opts.canAssign
      ? { label: t(`${K}.action.${label}`), assign: leads.map((l) => l.id), owner }
      : { label: t(`${K}.action.open`), to: list(owner) };

  const rows: LeadDecision[] = [];
  const free = team.unassigned.leads;
  if (free.length) {
    rows.push({
      key: 'free',
      icon: 'person',
      tone: lateCount(team.unassigned, now) ? 'danger' : 'warning',
      title: t(`${K}.decision.free`, { count: free.length }),
      detail: detail(free),
      action: give(free, null, 'assign'),
    });
  }
  const busy = team.members.filter((m) => m.leads.length);
  const awayMinutes = (m: (typeof busy)[number]) =>
    m.owner.online || !m.owner.lastSeenAt ? null : minutesSince(m.owner.lastSeenAt, now);
  const isAway = (m: (typeof busy)[number]) =>
    !m.owner.online && (!m.owner.lastSeenAt || awayMinutes(m)! >= AWAY_MINUTES);
  for (const m of busy.filter(isAway)) {
    const away = awayMinutes(m);
    const name = m.owner.fullName ?? '—';
    rows.push({
      key: `away:${m.owner.id}`,
      icon: 'person',
      tone: 'danger',
      title: away
        ? t(`${K}.decision.away`, { name, time: formatDurationMinutes(roughMinutes(away), t), count: m.leads.length })
        : t(`${K}.decision.never`, { name, count: m.leads.length }),
      detail: detail(m.leads),
      action: give(m.leads, m.owner.id, 'reassign'),
    });
  }
  for (const m of busy.filter((x) => !isAway(x))) {
    const name = m.owner.fullName ?? '—';
    const waits = m.leads.filter((l) => l.kind === 'waiting' && isLate(l, now));
    const calls = m.leads.filter((l) => l.kind === 'due');
    if (waits.length) {
      rows.push({
        key: `late:${m.owner.id}`,
        icon: 'clock',
        tone: 'danger',
        title: t(`${K}.decision.late`, { name, count: waits.length }),
        detail: detail(waits),
        action: { label: t(`${K}.action.open`), to: list(m.owner.id) },
      });
    }
    if (calls.length) {
      const one = calls.length === 1 ? calls[0]! : null;
      rows.push({
        key: `calls:${m.owner.id}`,
        icon: 'phone',
        tone: 'warning',
        title: one
          ? t(`${K}.decision.call`, { name: todoName(one, t), at: opts.date(one.since) })
          : t(`${K}.decision.calls`, { name, count: calls.length }),
        detail: one
          ? t(`${K}.decision.callDetail`, { name, time: formatDurationMinutes(minutesSince(one.since, now), t) })
          : detail(calls),
        action: one
          ? { label: t(`${K}.action.openOne`), to: `/order-requests?scope=all&id=${one.id}` }
          : { label: t(`${K}.action.open`), to: list(m.owner.id) },
      });
    }
  }
  return rows;
}

/** Gap ichida «2 soat 3 daqiqa» emas, «2 soat»: aniq vaqt ro'yxatda bor. */
export function roughMinutes(minutes: number): number {
  return minutes < 60 ? minutes : Math.floor(minutes / 60) * 60;
}
