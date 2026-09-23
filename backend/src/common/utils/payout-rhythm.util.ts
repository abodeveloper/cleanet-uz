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
 * Xodimning ritmi — FAQAT maosh turidan, xodimga alohida sozlanmaydi.
 *
 * - Kunlik → istalgan kuni (har kuni yoki 2–3 kunligini birdan): ishlagan
 *   puli darhol beriladi, shuning uchun «Bugun to'lanadi» da har kuni.
 * - Oylik (va oylik + ish) → oyda bir marta, korxonaning to'lov kunida.
 *   Undan oldin berilgan pul — AVANS (ishlab topilgan pul emas).
 * - Faqat ish (dona/foiz) → tabiiy javob yo'q, KORXONA sozlamasi
 *   (`payroll_settings.work_only_payout_rhythm`).
 *
 * Ilgari har xodimga qo'lda ritm tanlanardi («Odatdagidek / Har kuni /
 * Haftada …»): oylikchiga «Har kuni» qo'yish mumkin edi — ma'nosiz, va
 * foydalanuvchi «oylik xodimga kunlik pul berolmayman-ku» deb ko'rsatgan.
 * `compensation_plans.payout_rhythm` ustuni endi O'QILMAYDI
 * (migratsiya `1792090000000-PayoutRhythmFromWageType` uni tozalagan).
 */
export function resolvePayoutRhythm(input: {
  /** 'monthly' | 'daily' | 'none' (`WageType`). */
  wageType: string;
  workOnlyRhythm: PayoutRhythm | null | undefined;
}): PayoutRhythm {
  if (input.wageType === 'daily') return PayoutRhythm.DAILY;
  if (input.wageType === 'monthly') return PayoutRhythm.MONTHLY;
  const workOnly = input.workOnlyRhythm;
  // Eski «oyda ikki marta» — oyda bir marta.
  if (workOnly === PayoutRhythm.SEMI_MONTHLY) return PayoutRhythm.MONTHLY;
  // Sozlanmagan korxona — haftada bir marta (entity defaulti bilan bir xil).
  return workOnly && workOnly !== PayoutRhythm.ON_DEMAND
    ? workOnly
    : PayoutRhythm.WEEKLY;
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
    case PayoutRhythm.SEMI_MONTHLY: // eski qiymat — oyda bir marta
    case PayoutRhythm.MONTHLY:
      return p.d === clampDayOfMonth(schedule.dayOfMonth, dayKey);
    default:
      return false;
  }
}

/** `YYYY-MM-DD` ga kun qo'shadi/ayiradi (biznes kuni kaliti). */
function shiftDayKey(dayKey: string, days: number): string {
  const p = parts(dayKey);
  if (!p) return dayKey;
  const next = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
  return next.toISOString().slice(0, 10);
}

/**
 * Shu kundan OLDINGI to'lov kuni (bugun KIRMAYDI), yoki `null`.
 *
 * Nega kerak: `isPayoutDue` faqat «bugunmi?» deydi. Kassir 5-oktabrda
 * to'lay olmay qolsa, 6-oktabrda ro'yxat BO'SH bo'lar va to'lanmagan
 * oylik hech qayerda «kechikkan» bo'lib turmasdi — eslatma bir kunlik
 * edi va o'tib ketsa izsiz yo'qolardi.
 *
 * KUNLIK ritmda chaqirilmaydi: u yerda har kun to'lov kuni, ya'ni
 * «kechikish» tushunchasi yo'q (pul istalgan kuni beriladi).
 *
 * Qadam bilan qidiriladi — 400 kun yetarli: eng siyragi oylik ritm.
 */
export function previousPayoutDay(
  rhythm: PayoutRhythm,
  dayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): string | null {
  if (!parts(dayKey)) return null;
  if (rhythm === PayoutRhythm.DAILY) return null;
  let key = shiftDayKey(dayKey, -1);
  for (let i = 0; i < 400; i += 1) {
    if (isPayoutDue(rhythm, key, schedule)) return key;
    key = shiftDayKey(key, -1);
  }
  return null;
}

/**
 * Shu to'lov shu KUNGACHA bo'lgan ish uchun — davr oxiri.
 *
 * Kassirning ekranidagi summa BITTA qoldiq, lekin u ikki narsadan
 * iborat: to'lanayotgan davr va o'shandan keyin to'planib ulgurgani.
 * 5-oktabrda oylikchida bu sentabr okladi + 1–5 oktabr ulushi bo'lardi
 * va ekranda ularni ajratadigan hech narsa yo'q edi.
 *
 * - **Oylik** — o'tgan oyning oxirgi kuni: oylik «o'tgan oy uchun»
 *   beriladi, to'lov kuni esa keyingi oyning ichida turadi.
 * - **Haftalik** — kechagi kun: hafta to'lov kunida yopiladi.
 * - **Kunlik** — `null`: ajratadigan narsa yo'q, bugungi ish bugun
 *   beriladi.
 */
export function payoutPeriodEndDay(
  rhythm: PayoutRhythm,
  dayKey: string,
): string | null {
  const p = parts(dayKey);
  if (!p) return null;
  if (rhythm === PayoutRhythm.DAILY) return null;
  if (rhythm === PayoutRhythm.WEEKLY) return shiftDayKey(dayKey, -1);
  // Oylik (va eski «oyda ikki marta») — o'tgan oy oxiri.
  return shiftDayKey(`${p.y}-${String(p.m).padStart(2, '0')}-01`, -1);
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
