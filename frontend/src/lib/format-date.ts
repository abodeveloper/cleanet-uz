import { dictFor } from '@/i18n/resources';
import type { Locale } from '@/i18n/types';

const INTL_LOCALE: Record<Locale, string> = {
  'uz-Latn': 'uz-Latn-UZ',
  'uz-New': 'uz-Latn-UZ',
  'uz-Cyrl': 'uz-Cyrl-UZ',
  ru: 'ru-RU',
  en: 'en-US',
};

/** Brauzer Intl o'zbek tilida noto'g'ri format berishi mumkin (masalan, "2026 M06 27"). */
const MANUAL_LOCALES = new Set<Locale>(['uz-Latn', 'uz-New', 'uz-Cyrl']);

/**
 * Biznes vaqt mintaqasi — O'zbekiston (Asia/Tashkent, UTC+5, DST yo'q).
 * Backend bilan bir xil qat'iy ofset (BUSINESS_UTC_OFFSET_MINUTES).
 * Sana brauzer mintaqasidan qat'i nazar shu mintaqada ko'rsatiladi/kiritiladi.
 */
const BUSINESS_UTC_OFFSET_MINUTES = 5 * 60;
const BUSINESS_OFFSET_MS = BUSINESS_UTC_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * UTC instant'ni biznes mintaqasidagi "devor soati" ko'rinishiga o'giradi.
 * Natijadagi Date'ning UTC getter'lari (getUTCHours va h.k.) Toshkent vaqtini beradi —
 * brauzer mintaqasiga bog'liq emas.
 */
function toBusinessDate(date: Date): Date {
  return new Date(date.getTime() + BUSINESS_OFFSET_MS);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Biznes kunining UTC midnight kaliti (taqqoslash uchun). */
function businessDayUtcMs(bd: Date): number {
  return Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth(), bd.getUTCDate());
}

/**
 * -1 = kecha, 0 = bugun, 1 = ertaga; boshqa kunlar null.
 * Taqqoslash biznes mintaqasi bo'yicha.
 */
function relativeDayLabel(
  bd: Date,
  locale: Locale,
  now: Date = new Date(),
): string | null {
  const nowBd = toBusinessDate(now);
  const diffDays = Math.round(
    (businessDayUtcMs(bd) - businessDayUtcMs(nowBd)) / DAY_MS,
  );
  const labels = dictFor(locale).date;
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
    const ampm = hours < 12 ? 'AM' : 'PM';
    return `${hour12}:${minutes} ${ampm}`;
  }

  return `${pad(hours)}:${minutes}`;
}

function formatManual(bd: Date, locale: Locale, withTime: boolean): string {
  const months = dictFor(locale).date.months;
  const day = bd.getUTCDate();
  const month = months[bd.getUTCMonth()];
  const year = bd.getUTCFullYear();

  let result =
    locale === 'en' ? `${month} ${day}, ${year}` : `${day} ${month} ${year}`;

  if (withTime) {
    result = `${result}, ${formatTimePart(bd, locale)}`;
  }

  return result;
}

function formatAbsolute(
  bd: Date,
  locale: Locale,
  withTime: boolean,
): string {
  if (MANUAL_LOCALES.has(locale)) {
    return formatManual(bd, locale, withTime);
  }

  const intlTag = INTL_LOCALE[locale];

  try {
    if (Intl.DateTimeFormat.supportedLocalesOf([intlTag]).length > 0) {
      return new Intl.DateTimeFormat(
        intlTag,
        withTime
          ? {
              timeZone: 'UTC',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }
          : {
              timeZone: 'UTC',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            },
      ).format(bd);
    }
  } catch {
    // Intl fallback below
  }

  return formatManual(bd, locale, withTime);
}

/**
 * `absolute: true` — «Bugun / Kecha / Ertaga» YOZILMAYDI, har doim aniq sana.
 *
 * Nisbiy nom ekranda qulay: ro'yxatga qarayotgan odam uchun «Ertaga» darhol
 * o'qiladi. Lekin u O'QILGAN PAYTGA bog'liq, ya'ni hujjatdan tashqariga
 * chiqadigan har qanday matnda yolg'on bo'lib qoladi: imzolanadigan oylik
 * ro'yxatida «Davr: 1 sentabr — Ertaga» deb chop etilgan qog'oz ertasiga
 * qaysi kun haqida ekanini ayta olmaydi. Chop etish, eksport va shunga
 * o'xshash «qotib qoladigan» matnlarda shu bayroq ishlatiladi.
 */
export function formatDateValue(
  value: string | number | Date,
  locale: Locale,
  options: { withTime?: boolean; now?: Date; absolute?: boolean } = {},
): string {
  const date = parseDate(value);
  if (!date) return '—';

  const withTime = options.withTime ?? false;
  const bd = toBusinessDate(date);

  const relative = options.absolute
    ? null
    : relativeDayLabel(bd, locale, options.now);
  if (relative) {
    return withTime ? `${relative} ${formatTimePart(bd, locale)}` : relative;
  }

  return formatAbsolute(bd, locale, withTime);
}

/** Oy nomining boshqa oylar bilan adashmaydigan eng qisqa boshi («dek», lekin «iyun»/«iyul»). */
function shortMonth(months: readonly string[], index: number): string {
  const name = months[index];
  for (let len = 3; len < name.length; len += 1) {
    const head = name.slice(0, len);
    if (months.every((m, i) => i === index || !m.startsWith(head))) return head;
  }
  return name;
}

function dayMonthOf(bd: Date, locale: Locale): string {
  const month = shortMonth(dictFor(locale).date.months, bd.getUTCMonth());
  const day = bd.getUTCDate();
  return locale === 'en'
    ? `${month} ${day}`
    : locale === 'ru'
      ? `${day} ${month}`
      : `${day}-${month}`;
}

/** «23-dek» — kun tugmasida: «Ertaga» yonida aniq sanasi. */
export function formatDayMonth(value: string | number | Date, locale: Locale): string {
  const date = parseDate(value);
  return date ? dayMonthOf(toBusinessDate(date), locale) : '—';
}

const longDayMonth = (day: number | string, month: string, locale: Locale) =>
  locale === 'en' ? `${month} ${day}` : locale === 'ru' ? `${day} ${month}` : `${day}-${month}`;

/** «24-dekabr» — kun sarlavhasi: joy bor, qisqartirish shart emas. */
export function formatDayMonthLong(value: string | number | Date, locale: Locale): string {
  const date = parseDate(value);
  if (!date) return '—';
  const bd = toBusinessDate(date);
  return longDayMonth(bd.getUTCDate(), dictFor(locale).date.months[bd.getUTCMonth()]!, locale);
}

/** «14–19-dekabr»; ikki oyga tushsa «30-noy – 5-dek». */
export function formatDayRange(
  start: string | number | Date,
  end: string | number | Date,
  locale: Locale,
): string {
  const [a, b] = [parseDate(start), parseDate(end)];
  if (!a || !b) return '—';
  const [from, to] = [toBusinessDate(a), toBusinessDate(b)];
  if (from.getUTCMonth() !== to.getUTCMonth()) return `${dayMonthOf(from, locale)} – ${dayMonthOf(to, locale)}`;
  if (from.getUTCDate() === to.getUTCDate()) return formatDayMonthLong(start, locale);
  return longDayMonth(
    `${from.getUTCDate()}–${to.getUTCDate()}`,
    dictFor(locale).date.months[from.getUTCMonth()]!,
    locale,
  );
}

/**
 * Zich jadval uchun: «Bugun 18:00», «15-dek, 18:00»; boshqa yil bo'lsa yili
 * bilan. To'liq sana («15 dekabr 2026, 18:00») ustunlarni ekrandan chiqarib
 * yuborardi — u `title` da turadi.
 */
export function formatDateTimeShort(
  value: string | number | Date,
  locale: Locale,
  now: Date = new Date(),
): string {
  const date = parseDate(value);
  if (!date) return '—';
  const bd = toBusinessDate(date);
  const time = formatTimePart(bd, locale);
  const relative = relativeDayLabel(bd, locale, now);
  if (relative) return `${relative} ${time}`;

  const year = bd.getUTCFullYear();
  const dayMonth = dayMonthOf(bd, locale);
  const withYear =
    year === toBusinessDate(now).getUTCFullYear() ? dayMonth : `${dayMonth} ${year}`;
  return `${withYear}, ${time}`;
}

/**
 * Oraliq, zich: «16-dek, 04:30 → 08:30», boshqa kunda «16-dek, 08:30 →
 * 17-dek, 16:30». Ikkita to'liq sana telefonda uch qatorga bo'linardi.
 */
export function formatDateTimeRangeShort(
  start: string | number | Date,
  end: string | number | Date,
  locale: Locale,
  now: Date = new Date(),
): string {
  const a = parseDate(start);
  const b = parseDate(end);
  const from = formatDateTimeShort(start, locale, now);
  if (!a || !b) return from;
  const [bdA, bdB] = [toBusinessDate(a), toBusinessDate(b)];
  const to =
    businessDayUtcMs(bdA) === businessDayUtcMs(bdB)
      ? formatTimePart(bdB, locale)
      : formatDateTimeShort(end, locale, now);
  return `${from} → ${to}`;
}

/**
 * `datetime-local` input uchun — UTC ISO qiymatni biznes mintaqasidagi
 * "YYYY-MM-DDTHH:mm" ga aylantiradi (brauzer mintaqasidan mustaqil).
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

/**
 * `datetime-local` input qiymatini ("YYYY-MM-DDTHH:mm", biznes mintaqasi deb qabul
 * qilinadi) UTC ISO satriga aylantiradi. Backend'ga yuborish uchun.
 * Bo'sh bo'lsa undefined qaytadi.
 */
export function fromDatetimeLocalValue(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) {
    // Kutilmagan format — oddiy parse (fallback)
    const d = parseDate(value);
    return d ? d.toISOString() : undefined;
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
 * Qarz muddati kabi kunlik va'dalar uchun.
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
 * Lug'atdagi ruscha oylar kun bilan o'qiladi («28 декабря»). Kunsiz sarlavhada
 * bosh kelishik kerak: «Декабрь 2026», «Декабря 2026» emas.
 */
const RU_MONTHS_ALONE = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];

/**
 * Oy sarlavhasi (kalendar) — ilova tilidagi `date.months`.
 * `toLocaleDateString` emas: brauzer tili / o‘zbek Intl xato berishi mumkin.
 * Sana matnida oy kichik harf (`12 yanvar`); sarlavhada bosh harf (`Yanvar 2026`).
 */
export function formatMonthYear(
  year: number,
  monthIndex: number,
  locale: Locale,
): string {
  const months = locale === 'ru' ? RU_MONTHS_ALONE : dictFor(locale).date.months;
  const raw = months[monthIndex] ?? months[0];
  const month =
    raw.length > 0 ? raw.charAt(0).toLocaleUpperCase() + raw.slice(1) : raw;
  return `${month} ${year}`;
}

/**
 * `date` input ("YYYY-MM-DD") → UTC ISO. Kun oxiri (Toshkent 23:59:59):
 * o'sha kun hali muddat ichida; ertasi kundan kechikkan.
 * `datetime-local` kelib qolsa ham faqat sana olinadi.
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

/** Faqat soat («19:04») — chat xabari kabi kun alohida ko'rsatiladigan joy uchun. */
export function formatTimeOfDay(value: string | number | Date, locale: Locale): string {
  const date = parseDate(value);
  if (!date) return '—';
  return formatTimePart(toBusinessDate(date), locale);
}

/** Toshkent kuni kaliti («2026-11-19») — xabarlarni kun bo'yicha guruhlash. */
export function businessDayKey(value: string | number | Date): string {
  const date = parseDate(value);
  if (!date) return '';
  const bd = toBusinessDate(date);
  return `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(bd.getUTCDate())}`;
}
