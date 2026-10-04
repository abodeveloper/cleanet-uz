/**
 * Sana formati — webdagi `lib/format-date.ts` bilan bir xil qoidalar.
 * Biznes mintaqasi qat'iy: Asia/Tashkent (UTC+5, DST yo'q) — qurilma mintaqasi
 * boshqa bo'lsa ham xodim buyurtma vaqtini bir xil ko'radi.
 */
import { resources } from '~/i18n';
import type { Locale } from '~/i18n/types';

const INTL_LOCALE: Record<Locale, string> = {
  'uz-Latn': 'uz-Latn-UZ',
  'uz-Cyrl': 'uz-Cyrl-UZ',
  ru: 'ru-RU',
  en: 'en-US',
};

const MANUAL_LOCALES = new Set<Locale>(['uz-Latn', 'uz-Cyrl']);

const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toBusinessDate(date: Date): Date {
  return new Date(date.getTime() + BUSINESS_OFFSET_MS);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function businessDayUtcMs(bd: Date): number {
  return Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate());
}

function relativeDayLabel(
  bd: Date,
  locale: Locale,
  now: Date = new Date(),
): string | null {
  const nowBd = toBusinessDate(now);
  const diffDays = Math.round(
    (businessDayUtcMs(bd) - businessDayUtcMs(nowBd)) / DAY_MS,
  );
  const labels = resources[locale].date;
  if (diffDays === 0) return labels.today;
  if (diffDays === -1) return labels.yesterday;
  if (diffDays === 1) return labels.tomorrow;
  return null;
}

function formatTimePart(bd: Date, locale: Locale): string {
  const hours = bd.getUTCHours();
  const minutes = pad(bd.getUTCMinutes());
  if (locale === 'en') {
    const hour12 = hours % 12 || 12;
    return `${hour12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
  }
  return `${pad(hours)}:${minutes}`;
}

function formatManual(bd: Date, locale: Locale, withTime: boolean): string {
  const months = resources[locale].date.months;
  const day = bd.getUTCDate();
  const month = months[bd.getUTCMonth()];
  const year = bd.getUTCFullYear();

  let result =
    locale === 'en' ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;
  if (withTime) result = `${result}, ${formatTimePart(bd, locale)}`;
  return result;
}

function formatAbsolute(
  bd: Date,
  locale: Locale,
  withTime: boolean,
): string {
  if (MANUAL_LOCALES.has(locale)) return formatManual(bd, locale, withTime);

  try {
    const intlTag = INTL_LOCALE[locale];
    if (Intl.DateTimeFormat.supportedLocalesOf([intlTag]).length > 0) {
      return new Intl.DateTimeFormat(intlTag, {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        ...(withTime
          ? { hour: '2-digit' as const, minute: '2-digit' as const }
          : {}),
      }).format(bd);
    }
  } catch {
    // Intl mavjud emas — pastdagi qo'lda format
  }

  return formatManual(bd, locale, withTime);
}

export function formatDateValue(
  value: string | number | Date,
  locale: Locale,
  options: { withTime?: boolean; now?: Date; absolute?: boolean } = {},
): string {
  const date = parseDate(value);
  if (!date) return '—';

  const withTime = options.withTime ?? false;
  const bd = toBusinessDate(date);

  // Aniq sana — «Ertaga» emas: xabar keyin o'qilganda nisbiy so'z boshqa
  // kunni ko'rsatib qolardi (web `formatDateValue` bilan bir xil qoida).
  const relative = options.absolute
    ? null
    : relativeDayLabel(bd, locale, options.now);
  if (relative) {
    return withTime ? `${relative} ${formatTimePart(bd, locale)}` : relative;
  }

  return formatAbsolute(bd, locale, withTime);
}

/** Faqat soat: «14:35». Vazifa kartalarida sana ortiqcha joy egallamasin. */
export function formatTimeValue(
  value: string | number | Date,
  locale: Locale,
): string {
  const date = parseDate(value);
  if (!date) return '—';
  return formatTimePart(toBusinessDate(date), locale);
}

/**
 * «3 kun oldin» uslubidagi nisbiy vaqt. Kalitlar `notifications.*` da —
 * web bildirishnoma ro'yxati ham shularni ishlatadi, yangi kalit qo'shilmaydi.
 * Kelajakdagi vaqt uchun nisbiy shakl yo'q, shuning uchun to'liq sana qaytadi.
 */
export function relativeTime(
  value: string | number | Date,
  t: (key: string, params?: Record<string, string | number>) => string,
  locale: Locale,
  now: number = Date.now(),
): string {
  const date = parseDate(value);
  if (!date) return '—';

  const diffMs = now - date.getTime();
  if (diffMs < 0) return formatDateValue(date, locale, { withTime: true });

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return t('notifications.justNow');
  if (minutes < 60) return t('notifications.minutesAgo', { count: minutes });

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('notifications.hoursAgo', { count: hours });

  const days = Math.floor(hours / 24);
  if (days <= 7) return t('notifications.daysAgo', { count: days });

  return formatDateValue(date, locale);
}

/** ISO sana (YYYY-MM-DD) biznes mintaqasida — filtr/hisobot so'rovlari uchun. */
export function toBusinessDateKey(value: string | number | Date): string {
  const date = parseDate(value);
  if (!date) return '';
  const bd = toBusinessDate(date);
  return `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(bd.getUTCDate())}`;
}

/**
 * Web'dagi `datetime-local` yordamchilari — ulashilgan modullar (buyurtma,
 * qo'ng'iroq) shu funksiyalar bilan sanani UTC ga o'giradi. Mobilda ularni
 * sana tanlagich chaqiradi, natija bir xil: kiritilgan vaqt biznes
 * mintaqasida deb qabul qilinadi.
 */
export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = parseDate(iso);
  if (!date) return '';
  const bd = toBusinessDate(date);
  return `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(
    bd.getUTCDate(),
  )}T${pad(bd.getUTCHours())}:${pad(bd.getUTCMinutes())}`;
}

export function fromDatetimeLocalValue(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) {
    const parsed = parseDate(value);
    return parsed ? parsed.toISOString() : undefined;
  }
  const [, y, mo, d, h, mi, s] = match;
  const utcMs =
    Date.UTC(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      s ? Number(s) : 0,
    ) - BUSINESS_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

/**
 * `date` input uchun — UTC ISO → biznes kunining "YYYY-MM-DD" (soatsiz).
 * Qarz muddati kabi kunlik va'dalar uchun. Web bilan bir xil.
 */
export function toDateLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = parseDate(iso);
  if (!date) return '';
  const bd = toBusinessDate(date);
  return `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(
    bd.getUTCDate(),
  )}`;
}

/**
 * `date` input ("YYYY-MM-DD") → UTC ISO. Kun oxiri (Toshkent 23:59:59).
 * Web bilan bir xil.
 */
export function fromDateLocalValue(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const dateOnly = value.includes('T') ? value.slice(0, 10) : value.trim();
  const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const [, y, mo, d] = match;
  const utcMs =
    Date.UTC(Number(y), Number(mo) - 1, Number(d), 23, 59, 59) -
    BUSINESS_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

/**
 * Sana tanlagichdan kelgan `Date` ni backend uchun UTC ISO ga o'giradi.
 *
 * Tanlagich qurilma mintaqasidagi "devor soati"ni beradi. Uni biznes
 * mintaqasi (Toshkent) deb qabul qilamiz — xodim telefonida boshqa mintaqa
 * turgan bo'lsa ham, u ekranda ko'rgan soat aynan shu holda saqlanadi
 * (web'dagi `datetime-local` bilan bir xil xulq).
 */
export function fromPickedDate(date: Date): string | undefined {
  const local = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return fromDatetimeLocalValue(local);
}

/**
 * Sana tanlagichdan olingan kun → `YYYY-MM-DD`. Tanlagich telefon
 * mintaqasidagi devor soatini qaytaradi, odam esa aynan shu KUNNI tanlagan.
 */
export function pickedDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** «Sentabr 2026» — web `formatMonthYear` ko'zgusi (rag'bat davri nomi). */
export function formatMonthYear(year: number, monthIndex: number, locale: Locale): string {
  const months = resources[locale].date.months;
  const raw = months[monthIndex] ?? months[0];
  const month = raw.length > 0 ? raw.charAt(0).toLocaleUpperCase() + raw.slice(1) : raw;
  return `${month} ${year}`;
}
