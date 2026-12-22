import {
  businessDateKey,
  businessDayEndUtc,
} from '../../common/utils/business-time.util';
import { startView, type ItemStart } from '../../common/utils/item-start.util';
import type { ItemStep } from '../../common/utils/item-step.util';
import { isReadyInWorkshop } from './workshop-signals';

/**
 * «TSEX UMUMIY» — buyurtmaning bitta holati (egasi, 2026-12-22). Yuqoridagi
 * yakun, «Bugun / Ertaga» yorliqlari va qatordagi belgi shu yerdan: uchalasi bir
 * xil sanalsin. Signaldan ALOHIDA: signal «qismi tayyor» deb qaytganda muddat
 * haqida jim turadi, buyurtma esa ayni paytda kechikkan bo'lishi mumkin.
 */
export const ORDER_STATES = [
  'overdue',
  'risk',
  /** Boshlash vaqti o'tib ketdi, lekin hali ulgursa bo'ladi. */
  'start_now',
  /** Bugun `startBy` gacha boshlansin. */
  'start_by',
  /** Bugun; soati noma'lum (ish vaqti yoki me'yor yo'q). */
  'start_today',
  'start_tomorrow',
  /** Qolgan hamma ishning vaqti ma'lum va ulguradi. */
  'on_time',
  /** Ish ketyapti, me'yori noma'lum: «ulguradi» deb va'da berilmaydi. */
  'in_work',
  'queued',
  /** Bir buyumi hali tsexga qabul qilinmagan. */
  'not_accepted',
  'no_deadline',
] as const;
export type OrderStateType = (typeof ORDER_STATES)[number];
export type OrderState = { type: OrderStateType; startBy: string | null };

export type OrderDue = 'overdue' | 'today' | 'tomorrow' | 'later' | null;

/** Qaysi kunning ishi. Bugun 12:00 ga va'da qilingani 14:00 da — «kechikkan». */
export function orderDueOf(deadline: Date | null, now: Date): OrderDue {
  if (!deadline) return null;
  if (deadline < now) return 'overdue';
  const day = businessDateKey(deadline);
  if (day === businessDateKey(now)) return 'today';
  return day === tomorrowKey(now) ? 'tomorrow' : 'later';
}

const tomorrowKey = (now: Date) =>
  businessDateKey(new Date(businessDayEndUtc(now).getTime() + 60_000));

export type OrderStateItem = {
  status: string;
  /** Tsexdagi bosqichi; qabul kutayotgan yoki tayyor buyumda `null`. */
  step: ItemStep | null;
  /** `earliestReady` — pastki chegara. */
  readyBy: Date | null;
  /** Shoshilinch belgisisiz hisoblangan boshlash vaqti. */
  start: ItemStart | null;
  /** Qolgan ishlarining vaqti ma'lum; odatdagidan cho'zilib ketgani — ma'lum emas. */
  known: boolean;
  /** Navbatda va boshlanmagan: faqat unga «gacha boshlansin» deyiladi. */
  waiting: boolean;
};

export function orderStateOf(
  items: OrderStateItem[],
  deadline: Date | null,
  now: Date,
): OrderState {
  const plain = (type: OrderStateType): OrderState => ({ type, startBy: null });
  if (!deadline) return plain('no_deadline');
  const left = items.filter((i) => !isReadyInWorkshop(i.status));
  if (!left.length) return plain('on_time');
  if (deadline < now) return plain('overdue');
  if (left.some((i) => i.readyBy && i.readyBy > deadline)) return plain('risk');

  const starts = left.flatMap((i) => (i.waiting && i.start ? [i.start] : []));
  const today = starts
    .filter((s) => s.group !== 'later')
    .map((s) => startView(s, now));
  if (today.some((v) => v.passed)) return plain('start_now');
  const hours = today.flatMap((v) => v.startBy ?? []).sort();
  if (hours.length) return { type: 'start_by', startBy: hours[0] };
  if (today.length) return plain('start_today');

  if (left.some((i) => !i.step)) return plain('not_accepted');
  const known = left.every((i) => i.known);
  if (!known) return plain(starts.length ? 'queued' : 'in_work');
  const tomorrow = tomorrowKey(now);
  return plain(
    starts.some((s) => businessDateKey(s.startBy!) === tomorrow)
      ? 'start_tomorrow'
      : 'on_time',
  );
}

const DUE_ORDER: OrderDue[] = ['overdue', 'today', 'tomorrow', 'later', null];

/** Kun → nima qilish kerakligi → soat; teng bo'lsa — navbat tartibi. */
export function compareOrderDay(
  a: { due: OrderDue; state: OrderState },
  b: { due: OrderDue; state: OrderState },
): number {
  return (
    DUE_ORDER.indexOf(a.due) - DUE_ORDER.indexOf(b.due) ||
    ORDER_STATES.indexOf(a.state.type) - ORDER_STATES.indexOf(b.state.type) ||
    (a.state.startBy ?? '').localeCompare(b.state.startBy ?? '')
  );
}
