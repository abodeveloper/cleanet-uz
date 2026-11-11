import {
  businessDayEndUtc,
  businessDayStartUtc,
} from './business-time.util';
import { queueRank, type QueueRankInput } from './order-queue-rank.util';
import { windowDeadline, type TimeWindowKind } from './time-window.util';

export type DeadlineUrgency = 'overdue' | 'today' | 'upcoming' | null;

export type DeadlineOrderInput = {
  fulfillmentMode?: string | null;
  promisedAt?: Date | string | null;
  /** Buyurtma tayyor bo'lgan payt (`order-ready.util.ts`). */
  readyAt?: Date | string | null;
  /** Joyida yuvish: yuvuvchi yetib kelgan payt — tashrif o'tdi. */
  pickedUpAt?: Date | string | null;
  deliveryScheduledAt?: Date | string | null;
  deliveryWindowEnd?: Date | string | null;
  deliveryWindowKind?: string | null;
};

/**
 * Buyurtmaning AMALDAGI muddati — kechikkan / bugun / tartib shundan.
 * SQL aksi — `OrderQueryService.effectiveDeadlineSql` (bir xil bo'lishi
 * shart), web/mobil — `modules/orders/utils/deadline-urgency.ts`.
 *
 *  • Joyida yuvish: tashrif vaqti, faqat yuvuvchi yetib kelguncha.
 *  • Sex, hali TAYYOR EMAS: tayyor bo'lish muddati (yetkazish rejasi
 *    erta bo'lsa — u).
 *  • Sex, TAYYOR: tayyor bo'lish muddati BAJARILGAN — faqat kelishilgan
 *    yetkazish oralig'ining oxiri; reja yo'q bo'lsa muddat yo'q (gilam
 *    mijozni kutmoqda, bu kechikish emas).
 */
export function effectiveDeadline(order: DeadlineOrderInput): Date | null {
  if (order.fulfillmentMode === 'on_site') {
    return toDate(order.pickedUpAt) ? null : toDate(order.promisedAt);
  }
  const delivery = windowDeadline({
    at: toDate(order.deliveryScheduledAt),
    end: toDate(order.deliveryWindowEnd),
    kind: (order.deliveryWindowKind ?? null) as TimeWindowKind | null,
  });
  if (toDate(order.readyAt)) return delivery;
  const promised = toDate(order.promisedAt);
  if (delivery && promised) {
    return delivery.getTime() <= promised.getTime() ? delivery : promised;
  }
  return delivery ?? promised;
}

/** Biznes kuni bo‘yicha: kechikkan / bugun / kelgusi. */
export function deadlineUrgencyOf(
  deadline: Date | string | null | undefined,
  now = new Date(),
): DeadlineUrgency {
  const d = toDate(deadline);
  if (!d) return null;
  const t = d.getTime();
  if (t < businessDayStartUtc(now).getTime()) return 'overdue';
  if (t <= businessDayEndUtc(now).getTime()) return 'today';
  return 'upcoming';
}

export function urgencyRank(u: DeadlineUrgency): number {
  if (u === 'overdue') return 0;
  if (u === 'today') return 1;
  if (u === 'upcoming') return 2;
  return 3;
}

/**
 * Ideal tartib: shoshilinch → muddati o'tgan → bugun → tezkor → standart,
 * so'ng eng yaqin muddat.
 *
 * Shoshilinch muddatdan ham oldinda: u «hozir shu bilan shug'ullaning»
 * degani, kechikkan standart buyurtma esa navbatda kutadi.
 */
export function compareByQueueOrder(
  a: QueueRankInput & {
    urgency: DeadlineUrgency;
    deadlineAt?: Date | string | null;
  },
  b: QueueRankInput & {
    urgency: DeadlineUrgency;
    deadlineAt?: Date | string | null;
  },
): number {
  const urgentDiff = Number(!!b.isUrgent) - Number(!!a.isUrgent);
  if (urgentDiff !== 0) return urgentDiff;
  const ur = urgencyRank(a.urgency) - urgencyRank(b.urgency);
  if (ur !== 0) return ur;
  const qr = queueRank(a) - queueRank(b);
  if (qr !== 0) return qr;
  const at = toDate(a.deadlineAt)?.getTime() ?? Infinity;
  const bt = toDate(b.deadlineAt)?.getTime() ?? Infinity;
  return at - bt;
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
