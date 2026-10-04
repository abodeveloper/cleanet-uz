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
 * To'lov jadvali — HAMMAGA BITTA korxona jadvali (`work_payout_rhythm`,
 * ustun nomi tarixiy): har kuni / har hafta (odatiy) / oyda bir marta.
 * Asosiy maosh (kunlik stavka) ham, ish haqi ham shu kuni beriladi.
 *
 * Tarix: avval jadval maosh TURIDAN chiqardi (oylik — oyda bir, kunlik —
 * istalgan kuni), keyin pul turiga qarab bo'lindi (oklad — 5-sanada, ish
 * haqi — dushanba). Foydalanuvchi ikkalasida ham chalkashgan: «bugun
 * oylik beryapmizmi yoki ish haqimi?». Oklad olib tashlangach (hammada
 * kunlik stavka) jadval bitta bo'ldi — to'lov davri va hisobot davri bir.
 *
 * Xodimga alohida jadval YO'Q. `compensation_plans.payout_rhythm`
 * O'QILMAYDI. Eski oklad (`monthly`, faqat migratsiya qilinmagan reja)
 * o'z oylik jadvalida qoladi.
 */
export type PayoutComponentKind = 'base' | 'work';

export interface PayoutComponent {
  kind: PayoutComponentKind;
  rhythm: PayoutRhythm;
  /**
   * Asosiy maosh qismida — maosh TURI. Ritmdan bilib bo'lmaydi: «kunlik +
   * ish» xodimning kunligi haftalik jadvalda turadi, lekin u oklad emas —
   * avans ham emas, «Oylik» deb ham yozilmaydi.
   */
  wage?: 'monthly' | 'daily';
}

/** Korxonaning ish haqi jadvali — eski/bo'sh qiymatlar tozalanadi. */
export function normalizeWorkRhythm(
  rhythm: PayoutRhythm | null | undefined,
): PayoutRhythm {
  // Eski «oyda ikki marta» — oyda bir marta.
  if (rhythm === PayoutRhythm.SEMI_MONTHLY) return PayoutRhythm.MONTHLY;
  // Sozlanmagan korxona — haftada bir marta (entity defaulti bilan bir xil).
  return rhythm && rhythm !== PayoutRhythm.ON_DEMAND
    ? rhythm
    : PayoutRhythm.WEEKLY;
}

/**
 * Xodim pulining QISMLARI — asosiy maosh (kunlik stavka) va ish haqi.
 * Jadval ikkalasida bir xil (korxona jadvali); qismlar faqat hisob uchun
 * alohida (`payoutSplit`: davr oxiridan keyin tushgani kutib turadi) va
 * ekranda bitta qator bo'lib ko'rinadi (`mergePayoutParts`).
 * «Faqat ish» — faqat ish qismi, «faqat asosiy maosh» — faqat asosiy.
 */
export function payoutComponents(input: {
  /** 'daily_fixed' | 'daily' | 'none' | 'monthly' (`WageType`). */
  wageType: string;
  /** Ish bo'yicha haq hisoblanadimi (`resolveRates.workRatesEnabled`). */
  workRatesEnabled: boolean;
  workRhythm: PayoutRhythm | null | undefined;
}): PayoutComponent[] {
  const out: PayoutComponent[] = [];
  const withWork = input.workRatesEnabled || input.wageType === 'none';
  const rhythm = normalizeWorkRhythm(input.workRhythm);
  if (input.wageType === 'daily' || input.wageType === 'daily_fixed') {
    out.push({ kind: 'base', rhythm, wage: 'daily' });
  } else if (input.wageType === 'monthly') {
    // Eski oklad — o'z oylik jadvalida (migratsiya qilinmagan reja).
    out.push({ kind: 'base', rhythm: PayoutRhythm.MONTHLY, wage: 'monthly' });
  }
  if (withWork) out.push({ kind: 'work', rhythm });
  return out;
}

/**
 * Xodimning ASOSIY jadvali (bitta ritm kerak bo'lgan joylar uchun):
 * asosiy maosh bo'lsa uniki, bo'lmasa ish haqi jadvali.
 */
export function resolvePayoutRhythm(input: {
  wageType: string;
  /** Endi ahamiyatsiz — jadval hammaga bitta (eski chaqiruvlar uchun). */
  workRatesEnabled?: boolean;
  workRhythm: PayoutRhythm | null | undefined;
}): PayoutRhythm {
  if (input.wageType === 'monthly') return PayoutRhythm.MONTHLY;
  return normalizeWorkRhythm(input.workRhythm);
}

/**
 * Shu kun uchun qismning OXIRGI to'lov kuni (bugun ham kiradi) — shu
 * kungacha davr yopilgan. Kunlikda `null`: kutib turiladigan narsa yo'q.
 */
export function lastPayoutDay(
  rhythm: PayoutRhythm,
  dayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): string | null {
  if (rhythm === PayoutRhythm.DAILY) return null;
  return isPayoutDue(rhythm, dayKey, schedule)
    ? dayKey
    : previousPayoutDay(rhythm, dayKey, schedule);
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
  // Hafta — DUSHANBA–YAKSHANBA, to'lov kunidan qat'i nazar: to'lov o'zidan
  // oldingi TUGAGAN yakshanbagacha bo'lgan ish uchun (dushanba to'lansa —
  // kechagacha, shanba to'lansa — o'tgan yakshanbagacha). Ilgari davr «to'lov
  // kunidan oldingi 7 kun» edi va shanba to'lanadigan korxonada maosh
  // haftasi «shanba–juma» bo'lib, rag'bat va hisobot haftasiga to'g'ri
  // kelmasdi.
  if (rhythm === PayoutRhythm.WEEKLY) return shiftDayKey(dayKey, -isoWeekdayOfKey(dayKey));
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

/**
 * Haftalik to'lov DAVRI — berilgan kun qaysi to'lov kunida to'lanadi:
 * `payday` — kundan KEYINGI birinchi to'lov kuni (to'lov kunining o'zida
 * qilingan ish ham keyingisiga o'tadi), davr — undan oldingi 7 kun.
 * Shanba to'lovda 26-sentabr (shanba) → 26-sentabr … 2-oktabr, 3-oktabrda.
 *
 * Xodim hisobi va ro'yxat shu davr bilan ko'rsatiladi: pul haftada
 * beriladi-yu hisob oyma-oy bo'lsa, oy chegarasi haftani kesib, «oy
 * oxirida qoldiq bor» kabi chalkash raqam berardi (foydalanuvchi: «haftada
 * yopyapmiz, nega oylik hisobot?»).
 */
export function weeklyPeriodContaining(
  dayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): { from: string; to: string; payday: string } | null {
  if (!parts(dayKey)) return null;
  // Kun tushgan DUSHANBA–YAKSHANBA haftasi; to'lov kuni — yakshanbadan
  // keyingi birinchi sozlangan kun.
  const from = shiftDayKey(dayKey, -(isoWeekdayOfKey(dayKey) - 1));
  const to = shiftDayKey(from, 6);
  let k = shiftDayKey(to, 1);
  for (let i = 0; i < 7; i += 1) {
    if (isPayoutDue(PayoutRhythm.WEEKLY, k, schedule)) return { from, to, payday: k };
    k = shiftDayKey(k, 1);
  }
  return null;
}

