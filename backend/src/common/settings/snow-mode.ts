/**
 * Bayram qori — PLATFORMA sozlamasi (`platform_settings.snow_mode`, JSONB;
 * `null` — sozlanmagan, ya'ni odatiy davr). Uni faqat super admin
 * boshqaradi, hamma korxonaga bitta (owner, 2026-12-25). Davr YILSIZ
 * («12-25»): har yili o'zi boshlanib, o'zi tugaydi.
 *
 * Qor yog'ishini SERVER hal qiladi (`isSnowingNow`): ekranlar tayyor javob
 * oladi, telefon soati noto'g'ri bo'lsa ham adashmaydi.
 */
const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

export interface SnowMode {
  enabled: boolean;
  /** Birinchi kun, `MM-DD`. */
  from: string;
  /** Oxirgi kun (shu kun ham kiradi), `MM-DD`. Boshlanishdan oldin bo'lsa — yil almashadi. */
  to: string;
}

export const DEFAULT_SNOW_MODE: SnowMode = {
  enabled: true,
  from: '12-25',
  to: '01-05',
};

/** 29-fevral ham to'g'ri: kabisa bo'lmagan yilda taqqoslash baribir ishlaydi. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function monthDay(value: unknown, fallback: string): string {
  const m = typeof value === 'string' ? /^(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) return fallback;
  const days = MONTH_DAYS[Number(m[1]) - 1];
  const day = Number(m[2]);
  return days && day >= 1 && day <= days ? m[0] : fallback;
}

/** Saqlangan (yoki formadan kelgan) qiymat → to'liq sozlama; noto'g'ri qism — odatiy. */
export function sanitizeSnowMode(raw: unknown): SnowMode {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    enabled:
      typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_SNOW_MODE.enabled,
    from: monthDay(r.from, DEFAULT_SNOW_MODE.from),
    to: monthDay(r.to, DEFAULT_SNOW_MODE.to),
  };
}

/** Bugun (Toshkent vaqti) qor yog'adimi. */
export function isSnowingNow(raw: unknown, now: Date = new Date()): boolean {
  const { enabled, from, to } = sanitizeSnowMode(raw);
  if (!enabled) return false;
  const today = new Date(now.getTime() + BUSINESS_OFFSET_MS)
    .toISOString()
    .slice(5, 10);
  return from <= to
    ? today >= from && today <= to
    : today >= from || today <= to;
}
