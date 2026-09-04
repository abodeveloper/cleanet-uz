import {
  businessDayEndUtc,
  businessDayStartUtc,
} from './business-time.util';
import { queueRank, type QueueRankInput } from './order-queue-rank.util';

export type DeadlineUrgency = 'overdue' | 'today' | 'upcoming' | null;

/**
 * Ish kartalari uchun amaldagi muddat:
 * yetkazish rejasi bor bo‘lsa u, aks holda mijozga va’da.
 */
export function effectiveDeadline(
  deliveryScheduledAt?: Date | string | null,
  promisedAt?: Date | string | null,
): Date | null {
  const delivery = toDate(deliveryScheduledAt);
  const promised = toDate(promisedAt);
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
