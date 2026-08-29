import { businessDayEndUtc } from '../utils/business-time.util';

/**
 * Obuna davri — kun yoki oy.
 *
 * Faqat oy bilan ishlash yetarli emas: amalda «yarim oy», «bir hafta»,
 * «10 kun» kabi kelishuvlar uchraydi. Kunni oyga aylantirib yubormaymiz —
 * 15 kun 0.5 oy emas, aynan 15 kun.
 */
export const PERIOD_UNITS = ['day', 'month'] as const;
export type PeriodUnit = (typeof PERIOD_UNITS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Sanaga oy qo'shadi, oy oxirini to'g'ri hisoblaydi:
 * 31-yanvar + 1 oy = 28/29-fevral (32-fevralga o'tib ketmaydi).
 */
function addMonths(base: Date, months: number): Date {
  const result = new Date(base.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Davrni qo'shib, natijani biznes kunining oxiriga (Toshkent 23:59) keltiradi —
 * shunda «bugun tugaydi» degan kun to'liq ishlaydi.
 */
export function addPeriod(base: Date, unit: PeriodUnit, count: number): Date {
  const raw =
    unit === 'month'
      ? addMonths(base, count)
      : new Date(base.getTime() + count * DAY_MS);
  return businessDayEndUtc(raw);
}
