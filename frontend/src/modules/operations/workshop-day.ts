import type { OrderPart, OrderState, WorkshopOrderRow } from './api/operations.api';
import { stepText } from './workshop-attention';

/**
 * «TSEX UMUMIY» (egasi, 2026-12-22): yakun, yorliqlar va belgilar matni. Holatni
 * server aytadi (`workshop-order-state.ts`), bu yerda faqat sanaladi va so'zga
 * aylantiriladi — yakundagi son yorliqdagi qatorlar soniga teng chiqsin.
 */

type T = (key: string, params?: Record<string, string | number>) => string;

const O = 'workshopOverview';
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const DAY_TABS = ['today', 'tomorrow', 'all'] as const;
export type DayTab = (typeof DAY_TABS)[number];

export const inDayTab = (order: WorkshopOrderRow, tab: DayTab): boolean =>
  tab === 'all' || (tab === 'tomorrow' ? order.due === 'tomorrow' : order.due === 'today' || order.due === 'overdue');

const START_TODAY: OrderState['type'][] = ['start_now', 'start_by', 'start_today'];

/** Vaqti ma'lum va yetadi. Qolganida «xavf yo'q» deyilmaydi — bilinmaydi. */
const SAFE: OrderState['type'][] = ['on_time', 'start_by'];

/** Yakun: bugun nechta, nechtasi xavfda, keyingilaridan qaysini bugun boshlash kerak. */
export function dayVerdict(orders: WorkshopOrderRow[], t: T): { title: string; text: string } {
  const V = `${O}.verdict`;
  if (!orders.length) return { title: t(`${O}.empty`), text: '' };
  const today = orders.filter((o) => o.due === 'today');
  const next = orders.filter((o) => o.due === 'tomorrow' || o.due === 'later');
  const risk = today.filter((o) => o.state.type === 'risk').length;
  const overdue = orders.filter((o) => o.due === 'overdue').length;
  const laterRisk = next.filter((o) => o.state.type === 'risk').length;
  const start = next.filter((o) => START_TODAY.includes(o.state.type));
  const parts = [
    risk && overdue ? t(`${V}.riskAndOverdue`, { risk, overdue }) : null,
    risk && !overdue ? t(`${V}.risk`, { count: risk }) : null,
    overdue && !risk ? t(`${V}.overdue`, { count: overdue }) : null,
    laterRisk ? t(`${V}.laterRisk`, { count: laterRisk }) : null,
    today.length && !overdue && !laterRisk && today.every((o) => SAFE.includes(o.state.type)) ? t(`${V}.calm`) : null,
    start.length
      ? t(`${V}.${start.every((o) => o.due === 'tomorrow') ? 'startTomorrow' : 'startLater'}`, { count: start.length })
      : null,
  ];
  return {
    title: today.length ? t(`${V}.today`, { count: today.length }) : t(`${V}.todayNone`),
    text: parts.filter(Boolean).join(' '),
  };
}

export type StateTone = 'danger' | 'warning' | 'success' | 'muted';
const TONE: Partial<Record<OrderState['type'], StateTone>> = {
  overdue: 'danger',
  risk: 'warning',
  start_now: 'warning',
  start_by: 'warning',
  start_today: 'warning',
  on_time: 'success',
};

export function orderStateBadge(
  order: Pick<WorkshopOrderRow, 'state' | 'due'>,
  time: (iso: string) => string,
  t: T,
): { text: string; tone: StateTone } {
  const { type, startBy } = order.state;
  // Ertangi buyurtmada «bugun» aytiladi: «16:00 gacha» ertaga deb o'qilardi.
  const key = type === 'start_by' && order.due !== 'today' ? 'start_by_today' : type;
  return {
    text: t(`${O}.orderState.${key}`, startBy ? { time: time(startBy) } : undefined),
    tone: TONE[type] ?? 'muted',
  };
}

/** «2 ta parda qurimoqda, 17:20 gacha». */
export function orderPartText(
  part: OrderPart,
  format: { status: (status: string) => string; when: (iso: string) => string },
  t: T,
): string {
  const { state } = part;
  let text: string;
  if (state.type === 'ready') {
    text = state.place ? t(`${O}.state.readyAt`, { place: state.place }) : t(`${O}.state.ready`);
  } else if (state.type === 'status') text = format.status(state.status);
  else {
    text = stepText(state.step, state.workName, state.started, t);
    if (state.dryUntil) text = t(`${O}.dryUntil`, { state: text, time: format.when(state.dryUntil) });
  }
  const line = t(`${O}.part`, { count: part.count, kind: part.kindName.toLowerCase(), state: lower(text) });
  // Ruscha va inglizchada gap buyum nomidan boshlanadi.
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export type SolveOptions = { split: boolean; time: boolean; assign: boolean };

/**
 * Shu odam shu buyurtmada nima qila oladi. Hech narsa bo'lmasa `null`: bo'sh oyna
 * ochilmaydi, tugma buyurtmaning o'zini ochadi.
 */
export function solveOptions(order: WorkshopOrderRow, who: { office: boolean; owner: boolean }): SolveOptions | null {
  const { solve } = order;
  if (!solve) return null;
  const options = {
    split: who.office && solve.canSplit,
    time: who.office && !solve.byDelivery,
    assign: who.owner && solve.toStart.length > 0,
  };
  return options.split || options.time || options.assign ? options : null;
}
