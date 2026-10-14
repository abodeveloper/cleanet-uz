/**
 * Mijoz botining korxona sozlamalari (`companies.customer_bot_settings`).
 *
 * Model `field_rules` / `timing_rules` bilan bir xil: kalit yo'q = default,
 * saqlashda ham, o'qishda ham `sanitizeCustomerBotSettings` dan o'tadi.
 *
 * Defaultlar — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB qilingan
 * istisno (`internal_rules_enabled` bilan bir xil sabab): buyurtma so'rovi va
 * baho hech bir mavjud oqimni o'zgartirmaydi, faqat operator navbatiga /
 * buyurtma tarixiga YANGI yozuv qo'shadi. O'chirish bitta o'chirgich bilan.
 */

/** ISO hafta kuni: 1 = dushanba … 7 = yakshanba. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface CustomerBotHours {
  days: IsoWeekday[];
  /** Kun boshidan daqiqa (Toshkent vaqti). */
  open: number;
  close: number;
}

export interface CustomerBotSettings {
  /** Mijoz botdan buyurtma so'rovi yubora oladimi. */
  ordering: boolean;
  /** Buyurtma yopilgach botda baho so'raladimi. */
  rating: boolean;
  /** Mijozlar uchun ish vaqti; `null` = kiritilmagan (botda aytilmaydi). */
  hours: CustomerBotHours | null;
}

export const CUSTOMER_BOT_DEFAULTS: CustomerBotSettings = {
  ordering: true,
  rating: true,
  hours: null,
};

/** Shu bahodan past (≤) — rahbarga xabar ketadi va izoh so'raladi. */
export const LOW_RATING_MAX = 3;

const DAY_MINUTES = 24 * 60;

function minuteOf(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v)) {
    return v >= 0 && v <= DAY_MINUTES ? v : null;
  }
  if (typeof v === 'string') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
    return h * 60 + min;
  }
  return null;
}

function sanitizeHours(v: unknown): CustomerBotHours | null {
  if (!v || typeof v !== 'object') return null;
  const raw = v as Record<string, unknown>;
  const open = minuteOf(raw.open);
  const close = minuteOf(raw.close);
  if (open === null || close === null || close <= open) return null;
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.map(Number))]
        .filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7)
        .sort((a, b) => a - b)
    : [];
  if (days.length === 0) return null;
  return { days, open, close };
}

export function sanitizeCustomerBotSettings(
  stored: unknown,
): CustomerBotSettings {
  const raw =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>)
      : {};
  return {
    ordering:
      typeof raw.ordering === 'boolean'
        ? raw.ordering
        : CUSTOMER_BOT_DEFAULTS.ordering,
    rating:
      typeof raw.rating === 'boolean'
        ? raw.rating
        : CUSTOMER_BOT_DEFAULTS.rating,
    hours: sanitizeHours(raw.hours),
  };
}

/** Toshkent (UTC+5, yozgi vaqt yo'q) bo'yicha hafta kuni va daqiqa. */
function tashkentClock(at: Date): { weekday: IsoWeekday; minute: number } {
  const local = new Date(at.getTime() + 5 * 60 * 60_000);
  const jsDay = local.getUTCDay();
  return {
    weekday: (jsDay === 0 ? 7 : jsDay) as IsoWeekday,
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Hozir ish vaqtimi. Ish vaqti kiritilmagan bo'lsa — `null` (noma'lum). */
export function isWithinCustomerHours(
  hours: CustomerBotHours | null,
  at: Date = new Date(),
): boolean | null {
  if (!hours) return null;
  const { weekday, minute } = tashkentClock(at);
  return (
    hours.days.includes(weekday) && minute >= hours.open && minute < hours.close
  );
}

export function clockText(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
