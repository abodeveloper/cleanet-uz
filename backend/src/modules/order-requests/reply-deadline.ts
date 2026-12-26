import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import {
  addDays,
  isWorkingDate,
  workCalendarOf,
  type WorkCalendar,
} from '../../common/settings/work-calendar';
import { isoWeekdayOf } from '../../common/settings/attendance-rules';
import {
  COMPANY_TIMINGS,
  resolveTiming,
  type CompanyTimingRules,
} from '../../common/settings/timing-rules';

/**
 * Mijozga QACHONGACHA javob berish kerak — SOF qoida (egasi, 2026-12-26). Muddat
 * faqat ish vaqtida yuradi: kechasi yozgan mijozning vaqti ertalab ochilganda ketadi,
 * yopilishdan oldin yozganiniki ertasi kuni davom etadi. Ekrandagi rang ham,
 * operatorga va rahbarga xabar ham SHU ikki paytdan (`warnAt`, `replyBy`): ilgari
 * ekran o'tgan vaqtni o'zicha hisoblab, ertalab hamma tungi mijozni qizil qilardi.
 */
export type ReplyClock = {
  /** Javob muddati, daqiqa; 0 — o'chiq. */
  minutes: number;
  hours: Pick<CustomerBotHours, 'open' | 'close'> & { days: number[] | null };
  calendar: WorkCalendar | null;
};

export type ReplyTimes = {
  /** Operator ogohlantiriladigan payt (sariq). */
  warnAt: string | null;
  /** Muddat tugaydigan payt (qizil, rahbarga xabar). */
  replyBy: string | null;
};

export const NO_REPLY_TIMES: ReplyTimes = { warnAt: null, replyBy: null };

/** Ish vaqti kiritilmagan korxona: kechasi hech kim bezovta qilinmasin. */
const DEFAULT_HOURS = { open: 9 * 60, close: 20 * 60, days: null };
/** Uzoq bayram ham sig'sin, lekin cheksiz qidirilmasin. */
const SEARCH_DAYS = 21;
const TASHKENT_MS = 5 * 60 * 60_000;

export function replyClockOf(company: {
  timingRules?: CompanyTimingRules | null;
  customerBotSettings?: unknown;
  attendanceRules?: unknown;
}): ReplyClock {
  const hours = sanitizeCustomerBotSettings(company.customerBotSettings).hours;
  return {
    minutes: resolveTiming(
      COMPANY_TIMINGS.LEAD_RESPONSE_MINUTES,
      company.timingRules,
    ),
    hours: hours
      ? { open: hours.open, close: hours.close, days: [...hours.days] }
      : DEFAULT_HOURS,
    calendar: workCalendarOf(company.attendanceRules),
  };
}

/** Muddatdan qancha oldin operatorning o'ziga aytiladi: 15 daqiqada 5, qisqasida uchdan biri. */
export function warnLead(minutes: number): number {
  return Math.min(5, Math.ceil(minutes / 3));
}

/** Kun boshi (Toshkent) va shu kunning ish oynasi; dam olish kuni — `null`. */
function windowOf(
  clock: ReplyClock,
  date: string,
): { from: number; to: number } | null {
  const { days, open, close } = clock.hours;
  // Ish vaqti kiritilgan bo'lsa kunlari ham undan, bayram — kalendardan
  // (`customerSchedule` bilan bir qoida).
  const works = days
    ? days.includes(isoWeekdayOf(date)) &&
      !clock.calendar?.holidays.includes(date)
    : isWorkingDate(clock.calendar, date);
  if (!works || close <= open) return null;
  const start = Date.parse(`${date}T00:00:00Z`) - TASHKENT_MS;
  return { from: start + open * 60_000, to: start + close * 60_000 };
}

const dayOf = (ms: number) =>
  new Date(ms + TASHKENT_MS).toISOString().slice(0, 10);

/** `since` dan boshlab ish vaqtining `minutes` daqiqasi qachon tugaydi. */
function addWorkMinutes(
  since: number,
  minutes: number,
  clock: ReplyClock,
): number | null {
  let left = minutes * 60_000;
  let date = dayOf(since);
  for (let d = 0; d <= SEARCH_DAYS; d++, date = addDays(date, 1)) {
    const w = windowOf(clock, date);
    if (!w) continue;
    const from = Math.max(w.from, since);
    if (from >= w.to) continue;
    if (left <= w.to - from) return from + left;
    left -= w.to - from;
  }
  return null;
}

export function replyTimes(
  since: Date | string | null | undefined,
  clock: ReplyClock,
): ReplyTimes {
  if (!since || clock.minutes <= 0) return NO_REPLY_TIMES;
  const at = new Date(since).getTime();
  const iso = (ms: number | null) =>
    ms === null ? null : new Date(ms).toISOString();
  return {
    warnAt: iso(
      addWorkMinutes(at, clock.minutes - warnLead(clock.minutes), clock),
    ),
    replyBy: iso(addWorkMinutes(at, clock.minutes, clock)),
  };
}

/** Hozir ish vaqtimi — xabarlar faqat shunda ketadi. */
export function replyOpen(now: Date, clock: ReplyClock): boolean {
  const w = windowOf(clock, dayOf(now.getTime()));
  return !!w && now.getTime() >= w.from && now.getTime() < w.to;
}
