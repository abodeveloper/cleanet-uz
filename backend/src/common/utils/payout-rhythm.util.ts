import { PayoutRhythm } from '../enums';

/**
 * To'lov ritmi — «bugun kimga pul berish kerak» degan savolning YAGONA
 * javobi. Sof funksiya: sana kaliti kiradi, ha/yo'q chiqadi.
 *
 * Nega alohida fayl va nega sof: bu qaror uch joyda kerak — server
 * ro'yxati, web va mobil. Uch joyda uch xil yozilsa kassir ekranida
 * turgan odam servernikidan farq qilardi. Web/mobil ko'zgusi:
 * `frontend/src/modules/payroll/payout-rhythm.ts`.
 *
 * Sana KALENDAR kuni (`YYYY-MM-DD`, biznes kuni) bo'yicha — lahza emas.
 * `new Date(...)` dan hafta kuni olinsa server vaqt mintaqasi javobni
 * o'zgartirardi: Toshkentda dushanba bo'lgan payt UTC'da hali yakshanba.
 */

export interface PayoutSchedule {
  /** `WEEKLY`: 1 = dushanba … 7 = yakshanba (ISO). */
  weekday: number;
  /** `MONTHLY`: oyning kuni (1–31). Oyda yo'q bo'lsa oxirgi kunga qisiladi. */
  dayOfMonth: number;
}

/** Sozlanmagan korxona: har oyning 5-kuni, haftalikda dushanba. */
export const DEFAULT_PAYOUT_SCHEDULE: PayoutSchedule = {
  weekday: 1,
  dayOfMonth: 5,
};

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

/** `YYYY-MM-DD` oyidagi kunlar soni. */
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

/**
 * Oyning kuni chegaraga QISILADI: 31 tanlangan bo'lsa fevralda 28/29,
 * aprelda 30 bo'ladi. Aks holda shunday oylarda to'lov kuni umuman
 * kelmas va xodim ro'yxatda hech qachon chiqmasdi.
 */
export function clampDayOfMonth(dayOfMonth: number, dayKey: string): number {
  const last = daysInMonthOfKey(dayKey);
  if (!last) return 0;
  if (!Number.isFinite(dayOfMonth)) return last;
  return Math.min(Math.max(Math.trunc(dayOfMonth), 1), last);
}

/**
 * Xodimning AMALDAGI ritmi.
 *
 * Default — «Maosh turiga qarab» (`planRhythm = null`): kunlik ishchi
 * pulini har kuni, oylikchi oyda bir marta oladi. Bu deyarli har doim
 * shunday va ilgari rahbar har bir kunlik xodimga ritmni QO'LDA
 * qo'yishi kerak edi (default hammaga «oyda bir marta» edi) — mantiqsiz.
 * Qo'lda tanlov faqat ISTISNO uchun: kunlik ishlab pulini oyda bir yig'ib
 * oladigan odam.
 *
 * «Faqat ish» (dona/foiz) xodimida tabiiy javob yo'q — korxonaga qarab
 * har xil, shuning uchun u KORXONA sozlamasidan
 * (`payroll_settings.work_only_payout_rhythm`).
 *
 * Eski `on_demand` qiymati ham «maosh turiga qarab» deb o'qiladi.
 */
export function resolvePayoutRhythm(input: {
  planRhythm: PayoutRhythm | null | undefined;
  /** 'monthly' | 'daily' | 'none' (`WageType`). */
  wageType: string;
  workOnlyRhythm: PayoutRhythm | null | undefined;
}): PayoutRhythm {
  const manual = input.planRhythm;
  if (manual && manual !== PayoutRhythm.ON_DEMAND) return manual;
  if (input.wageType === 'daily') return PayoutRhythm.DAILY;
  if (input.wageType === 'monthly') return PayoutRhythm.MONTHLY;
  const workOnly = input.workOnlyRhythm;
  return workOnly && workOnly !== PayoutRhythm.ON_DEMAND
    ? workOnly
    : PayoutRhythm.MONTHLY;
}

/** Shu kuni to'lov kutiladimi. */
export function isPayoutDue(
  rhythm: PayoutRhythm,
  dayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): boolean {
  const p = parts(dayKey);
  if (!p) return false;

  switch (rhythm) {
    case PayoutRhythm.DAILY:
      return true;
    case PayoutRhythm.WEEKLY:
      return isoWeekdayOfKey(dayKey) === normalizeWeekday(schedule.weekday);
    case PayoutRhythm.SEMI_MONTHLY:
      // Avans + yakuniy. Oxirgi kun ataylab qattiq 30/31 emas: qisqa oyda
      // yakuniy to'lov kuni yo'qolib qolardi.
      return p.d === 15 || p.d === daysInMonthOfKey(dayKey);
    case PayoutRhythm.MONTHLY:
      return p.d === clampDayOfMonth(schedule.dayOfMonth, dayKey);
    default:
      return false;
  }
}

/** 1–7 oralig'iga keltiradi; buzuq qiymatda dushanba. */
export function normalizeWeekday(weekday: number): number {
  if (!Number.isFinite(weekday)) return DEFAULT_PAYOUT_SCHEDULE.weekday;
  const n = Math.trunc(weekday);
  if (n < 1 || n > 7) return DEFAULT_PAYOUT_SCHEDULE.weekday;
  return n;
}

/**
 * Mijozdan kelgan jadvalni tozalaydi — sozlamani saqlashda ham, o'qishda
 * ham. Buzuq qiymat bazaga tushsa to'lov kuni hech qachon kelmasdi.
 */
export function normalizePayoutSchedule(
  input: Partial<PayoutSchedule> | null | undefined,
): PayoutSchedule {
  const weekday = normalizeWeekday(
    input?.weekday ?? DEFAULT_PAYOUT_SCHEDULE.weekday,
  );
  const raw = input?.dayOfMonth ?? DEFAULT_PAYOUT_SCHEDULE.dayOfMonth;
  const dayOfMonth = Number.isFinite(raw)
    ? Math.min(Math.max(Math.trunc(raw), 1), 31)
    : DEFAULT_PAYOUT_SCHEDULE.dayOfMonth;
  return { weekday, dayOfMonth };
}
