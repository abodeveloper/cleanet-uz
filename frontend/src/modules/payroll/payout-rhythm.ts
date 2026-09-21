import type { PayoutRhythm } from './types';

/**
 * To'lov ritmi — backenddagi `common/utils/payout-rhythm.util.ts` ning
 * KO'ZGUSI (web va mobil ulashadi).
 *
 * Nega ko'zgu kerak: kassir ekrani «bugun kimga to'lash kerak» ro'yxatini
 * serverdan oladi, lekin sozlamalar oynasi «bu ritmda keyingi to'lov
 * qachon?» degan savolga o'zi javob berishi kerak — har tanlovda serverga
 * so'rov yuborish oynani sekin va ma'nosiz qilardi. Ikki joyda ikki xil
 * qoida bo'lsa sozlamada ko'rsatilgan sana kassir ro'yxatidan farq
 * qilardi.
 *
 * Sana KALENDAR kuni (`YYYY-MM-DD`) bo'yicha — `new Date()` dan hafta
 * kuni olinsa brauzer mintaqasi javobni o'zgartirardi.
 */

export interface PayoutSchedule {
  /** `weekly`: 1 = dushanba … 7 = yakshanba (ISO). */
  weekday: number;
  /** `monthly`: oyning kuni (qisqa oyda oxirgi kunga qisiladi). */
  dayOfMonth: number;
}

export const DEFAULT_PAYOUT_SCHEDULE: PayoutSchedule = {
  weekday: 1,
  dayOfMonth: 5,
};

/**
 * Qo'lda tanlash mumkin bo'lgan ritmlar — ekran tartibida. Xodim
 * rejasida bundan oldin «Maosh turiga qarab» (`null`) turadi va u
 * default. Eski `on_demand` tanlanmaydi: istalgan xodimga istalgan kuni
 * pul berish baribir mumkin, u faqat «ro'yxatda chiqmasin» degani edi.
 */
export const PAYOUT_RHYTHMS: SelectablePayoutRhythm[] = [
  'daily',
  'weekly',
  'semi_monthly',
  'monthly',
];

export type SelectablePayoutRhythm = Exclude<PayoutRhythm, 'on_demand'>;

/**
 * Xodimning AMALDAGI ritmi — backend `resolvePayoutRhythm` ning ko'zgusi.
 * Qo'lda tanlangan istisno bo'lmasa maosh turidan: kunlik — har kuni,
 * oylik — oyda bir marta, «faqat ish» — korxona sozlamasidan.
 */
export function resolvePayoutRhythm(input: {
  planRhythm: PayoutRhythm | null | undefined;
  wageType: string;
  workOnlyRhythm: PayoutRhythm | null | undefined;
}): SelectablePayoutRhythm {
  const manual = input.planRhythm;
  if (manual && manual !== 'on_demand') return manual;
  if (input.wageType === 'daily') return 'daily';
  if (input.wageType === 'monthly') return 'monthly';
  const workOnly = input.workOnlyRhythm;
  return workOnly && workOnly !== 'on_demand' ? workOnly : 'monthly';
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(dayKey: string): { y: number; m: number; d: number } | null {
  const match = DAY_KEY.exec(dayKey);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function daysInMonthOfKey(dayKey: string): number {
  const p = parts(dayKey);
  if (!p) return 0;
  return new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
}

/** ISO hafta kuni: 1 = dushanba … 7 = yakshanba. */
export function isoWeekdayOfKey(dayKey: string): number {
  const p = parts(dayKey);
  if (!p) return 0;
  const wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function clampDayOfMonth(dayOfMonth: number, dayKey: string): number {
  const last = daysInMonthOfKey(dayKey);
  if (!last) return 0;
  if (!Number.isFinite(dayOfMonth)) return last;
  return Math.min(Math.max(Math.trunc(dayOfMonth), 1), last);
}

export function isPayoutDue(
  rhythm: PayoutRhythm,
  dayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): boolean {
  const p = parts(dayKey);
  if (!p) return false;

  switch (rhythm) {
    case 'daily':
      return true;
    case 'weekly':
      return isoWeekdayOfKey(dayKey) === schedule.weekday;
    case 'semi_monthly':
      // Oxirgi kun ataylab qattiq 30/31 emas: qisqa oyda yakuniy to'lov
      // kuni umuman kelmasdi.
      return p.d === 15 || p.d === daysInMonthOfKey(dayKey);
    case 'monthly':
      return p.d === clampDayOfMonth(schedule.dayOfMonth, dayKey);
    default:
      return false;
  }
}

function addDayKey(dayKey: string, days: number): string {
  const p = parts(dayKey);
  if (!p) return dayKey;
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
  return next.toISOString().slice(0, 10);
}

/**
 * Shu ritmda KEYINGI to'lov kuni (bugundan boshlab, bugun ham bo'lishi
 * mumkin).
 *
 * Sozlamalar oynasida «keyingi to'lov: 5-oktabr» deb ko'rsatish uchun:
 * ritm nomi yolg'iz turganda («Oyda bir marta») odam qaysi kunni
 * tanlaganini eslab qolishi kerak bo'lardi.
 *
 * Qadam bilan qidiriladi — 400 kun yetarli: eng siyragi oylik ritm.
 */
export function nextPayoutDay(
  rhythm: PayoutRhythm,
  fromDayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): string | null {
  if (!parts(fromDayKey)) return null;
  let key = fromDayKey;
  for (let i = 0; i < 400; i += 1) {
    if (isPayoutDue(rhythm, key, schedule)) return key;
    key = addDayKey(key, 1);
  }
  return null;
}
