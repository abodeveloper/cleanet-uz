import {
  businessDayEndUtc,
  businessDayStartUtc,
} from './business-time.util';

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
 * Ideal tartib: muddati o‘tgan → bugun → tezkor → qolganlar,
 * so‘ng eng yaqin muddat.
 */
export function compareByDeadlineThenExpress(
  a: {
    urgency: DeadlineUrgency;
    priority?: string | null;
    deadlineAt?: Date | string | null;
  },
  b: {
    urgency: DeadlineUrgency;
    priority?: string | null;
    deadlineAt?: Date | string | null;
  },
): number {
  const ur = urgencyRank(a.urgency) - urgencyRank(b.urgency);
  if (ur !== 0) return ur;
  const ae = a.priority === 'express' ? 0 : 1;
  const be = b.priority === 'express' ? 0 : 1;
  if (ae !== be) return ae - be;
  const at = toDate(a.deadlineAt)?.getTime() ?? Infinity;
  const bt = toDate(b.deadlineAt)?.getTime() ?? Infinity;
  return at - bt;
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
