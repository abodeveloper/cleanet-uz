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
 * Ritmlar ro'yxati — faqat KORXONA sozlamasida («faqat ish» xodimlari
 * uchun). Xodimga alohida ritm tanlanmaydi. Eski `on_demand` yo'q.
 */
export const PAYOUT_RHYTHMS: SelectablePayoutRhythm[] = ['daily', 'weekly', 'monthly'];

/** Eski `on_demand` va «oyda ikki marta» (`semi_monthly`) tanlanmaydi. */
export type SelectablePayoutRhythm = Exclude<PayoutRhythm, 'on_demand' | 'semi_monthly'>;

/** Korxonaning ish haqi jadvali — backend `normalizeWorkRhythm` ko'zgusi. */
export function normalizeWorkRhythm(
  rhythm: PayoutRhythm | null | undefined,
): SelectablePayoutRhythm {
  // Eski «oyda ikki marta» — oyda bir marta.
  if (rhythm === 'semi_monthly') return 'monthly';
  // Sozlanmagan korxona — haftada bir marta (backend bilan bir xil).
  return rhythm && rhythm !== 'on_demand' ? rhythm : 'weekly';
}

export type PayoutComponentKind = 'base' | 'work';

export interface PayoutComponent {
  kind: PayoutComponentKind;
  rhythm: SelectablePayoutRhythm;
  /** Asosiy maosh qismida — maosh turi (ritmdan bilinmaydi). */
  wage?: 'monthly' | 'daily';
}

/**
 * Backend `payoutComponents` ko'zgusi: jadval HAMMAGA bitta — korxona
 * jadvali (asosiy maosh ham, ish haqi ham shu kuni). Qismlar faqat hisob
 * uchun alohida. Eski oklad (migratsiya qilinmagan) — oyda bir marta.
 */
export function payoutComponents(input: {
  wageType: string;
  workRatesEnabled: boolean;
  workRhythm: PayoutRhythm | null | undefined;
}): PayoutComponent[] {
  const out: PayoutComponent[] = [];
  const withWork = input.workRatesEnabled || input.wageType === 'none';
  const rhythm = normalizeWorkRhythm(input.workRhythm);
  if (input.wageType === 'daily' || input.wageType === 'daily_fixed') {
    out.push({ kind: 'base', rhythm, wage: 'daily' });
  } else if (input.wageType === 'monthly') {
    out.push({ kind: 'base', rhythm: 'monthly', wage: 'monthly' });
  }
  if (withWork) out.push({ kind: 'work', rhythm });
  return out;
}

/**
 * EKRAN uchun: jadvali bir xil qismlar BITTA qatorga birlashadi. Kunlik +
 * ish xodimda ikkala qism ham dushanba — «Kunlik haq: har hafta · Ish
 * haqi: har hafta» deb ikki marta yozish bitta to'lov kunini ikkita qilib
 * ko'rsatardi. Hisob-kitobda qismlar alohida qoladi.
 */
export function mergePayoutParts<
  P extends { kind: PayoutComponentKind; rhythm: string; wage?: 'monthly' | 'daily' | null },
>(
  parts: P[],
): (P & { merged: boolean })[] {
  const out: (P & { merged: boolean })[] = [];
  for (const p of parts) {
    const same = out.find((o) => o.rhythm === p.rhythm);
    if (same) {
      same.merged = true;
      if (p.kind === 'base') {
        same.kind = 'base';
        same.wage = p.wage;
      }
      continue;
    }
    out.push({ ...p, merged: false });
  }
  return out;
}

/** Qism nomi kaliti — «Oylik» / «Kunlik haq» / «Ish haqi» yoki birlashgani. */
export function payoutPartLabelKey(p: {
  kind: PayoutComponentKind;
  rhythm: string;
  wage?: 'monthly' | 'daily' | null;
  merged?: boolean;
}): string {
  // Eski javobda `wage` yo'q — ritmdan (ilgari kunlik faqat `daily` edi).
  const daily = p.wage ? p.wage === 'daily' : p.rhythm === 'daily';
  if (p.merged) {
    return daily ? 'payday.parts.dailyAndWork' : 'payday.parts.salaryAndWork';
  }
  if (p.kind === 'work') return 'payday.parts.work';
  return daily ? 'payday.parts.daily' : 'payday.parts.salary';
}

/**
 * Xodimning ASOSIY jadvali (bitta ritm kerak joylar uchun) — backend
 * `resolvePayoutRhythm` ko'zgusi: asosiy maosh bo'lsa uniki, bo'lmasa ish
 * haqi jadvali.
 */
export function resolvePayoutRhythm(input: {
  wageType: string;
  workRatesEnabled?: boolean;
  workRhythm: PayoutRhythm | null | undefined;
}): SelectablePayoutRhythm {
  if (input.wageType === 'monthly') return 'monthly';
  return normalizeWorkRhythm(input.workRhythm);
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
    case 'semi_monthly': // eski qiymat — oyda bir marta
    case 'monthly':
      return p.d === clampDayOfMonth(schedule.dayOfMonth, dayKey);
    default:
      return false;
  }
}

/**
 * Shu kundan OLDINGI to'lov kuni (bugun KIRMAYDI) — backend
 * `previousPayoutDay` ning ko'zgusi.
 *
 * Kunlik ritmda `null`: u yerda har kun to'lov kuni, ya'ni «kechikish»
 * tushunchasi yo'q.
 */
export function previousPayoutDay(
  rhythm: PayoutRhythm,
  fromDayKey: string,
  schedule: PayoutSchedule = DEFAULT_PAYOUT_SCHEDULE,
): string | null {
  if (!parts(fromDayKey)) return null;
  if (rhythm === 'daily') return null;
  let key = addDayKey(fromDayKey, -1);
  for (let i = 0; i < 400; i += 1) {
    if (isPayoutDue(rhythm, key, schedule)) return key;
    key = addDayKey(key, -1);
  }
  return null;
}

/**
 * Shu to'lov qaysi KUNGACHA bo'lgan ish uchun — backend
 * `payoutPeriodEndDay` ning ko'zgusi. Oylikda o'tgan oy oxiri,
 * haftalikda o'tgan yakshanba (hafta dushanba–yakshanba), kunlikda `null`.
 */
export function payoutPeriodEndDay(
  rhythm: PayoutRhythm,
  dayKey: string,
): string | null {
  const p = parts(dayKey);
  if (!p) return null;
  if (rhythm === 'daily') return null;
  // Hafta — dushanba–yakshanba: to'lov o'zidan oldingi tugagan yakshanbagacha.
  if (rhythm === 'weekly') return addDayKey(dayKey, -isoWeekdayOfKey(dayKey));
  return addDayKey(`${p.y}-${String(p.m).padStart(2, '0')}-01`, -1);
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
