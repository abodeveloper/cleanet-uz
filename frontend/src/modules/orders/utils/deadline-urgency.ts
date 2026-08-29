/**
 * Muddat urgensi — web va mobil ulashilgan.
 * Backend `deadline-urgency.util.ts` bilan bir xil qoida (Tashkent kuni).
 */

const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

export type DeadlineUrgency = 'overdue' | 'today' | 'upcoming' | null;

function businessDayStartUtc(date: Date): Date {
  const bd = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  const startWallMs = Date.UTC(
    bd.getUTCFullYear(),
    bd.getUTCMonth(),
    bd.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(startWallMs - BUSINESS_OFFSET_MS);
}

function businessDayEndUtc(date: Date): Date {
  return new Date(businessDayStartUtc(date).getTime() + 24 * 60 * 60 * 1000 - 1);
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Yetkazish rejasi yoki va’da — qaysi yaqinroq / mavjud. */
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

export function orderDeadlineUrgency(
  order: {
    deliveryScheduledAt?: string | Date | null;
    promisedAt?: string | Date | null;
  },
  now = new Date(),
): DeadlineUrgency {
  return deadlineUrgencyOf(
    effectiveDeadline(order.deliveryScheduledAt, order.promisedAt),
    now,
  );
}
