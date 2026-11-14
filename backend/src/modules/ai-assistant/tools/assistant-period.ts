/**
 * Tool davri: tayyor davr (`last30`, `thisMonth` …) YOKI ixtiyoriy oraliq
 * (`dateFrom`/`dateTo`, Toshkent kalendar kuni). Hisobot servislari
 * `period: custom` ni allaqachon qo'llaydi — bu yerda faqat model
 * qiymatini tekshirib so'rovga va YORLIQQA aylantiramiz.
 *
 * Yorliqda aniq sanalar ham turadi («oxirgi 30 kun (2026-10-16 — 2026-11-14)»):
 * ilgari xulosada xom kod («davr: last30») turardi va model «30 kun»
 * qaysi kunlar ekanini bilmasdi. Sof — servis va vaqt tashqaridan.
 */
import {
  DateRangePeriod,
  type DateRangeQueryDto,
} from '../../../common/dto/date-range-query.dto';
import {
  BUSINESS_UTC_OFFSET_MINUTES,
  resolveDateRange,
} from '../../../common/utils/date-range.util';

export type ToolRange = {
  query: DateRangeQueryDto;
  label: string;
};

/** Juda uzun oraliq og'ir so'rov — bir yildan sal ko'pi yetadi (mavsum). */
export const MAX_CUSTOM_RANGE_DAYS = 400;

const PERIOD_WORDS: Record<DateRangePeriod, string> = {
  [DateRangePeriod.TODAY]: 'bugun',
  [DateRangePeriod.YESTERDAY]: 'kecha',
  [DateRangePeriod.LAST7]: 'oxirgi 7 kun',
  [DateRangePeriod.LAST30]: 'oxirgi 30 kun',
  [DateRangePeriod.THIS_WEEK]: 'shu hafta',
  [DateRangePeriod.LAST_WEEK]: 'o‘tgan hafta',
  [DateRangePeriod.THIS_MONTH]: 'shu oy',
  [DateRangePeriod.LAST_MONTH]: 'o‘tgan oy',
  [DateRangePeriod.THIS_YEAR]: 'shu yil',
  [DateRangePeriod.CUSTOM]: 'tanlangan davr',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC lahza → Toshkent kalendar kuni `YYYY-MM-DD`. */
export function businessDateOf(instant: Date): string {
  return new Date(instant.getTime() + BUSINESS_UTC_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

function validDay(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(`${m[0]}T00:00:00Z`);
  // 2026-02-31 kabi sana JS'da boshqa kunga aylanadi — rad etiladi.
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[0]
    ? null
    : m[0];
}

/**
 * Model bergan oraliqni tekshiradi: ikkala chekka ham to'g'ri sana, boshi
 * oxiridan keyin emas, kelajak bugun bilan kesiladi, uzunligi chegarada.
 * Yaroqsiz — `null` (tayyor davrga qaytiladi).
 */
export function sanitizeCustomRange(
  dateFrom: unknown,
  dateTo: unknown,
  now: Date = new Date(),
): { dateFrom: string; dateTo: string } | null {
  const today = businessDateOf(now);
  const from = validDay(dateFrom);
  let to = validDay(dateTo) ?? (from ? today : null);
  if (!from || !to) return null;
  if (to > today) to = today;
  if (from > to) return null;
  const days =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS +
    1;
  if (days > MAX_CUSTOM_RANGE_DAYS) return null;
  return { dateFrom: from, dateTo: to };
}

export function resolveToolRange(
  params:
    | { period?: DateRangePeriod; dateFrom?: string; dateTo?: string }
    | undefined,
  fallback: DateRangePeriod,
  now: Date = new Date(),
): ToolRange {
  if (params?.dateFrom) {
    const custom = sanitizeCustomRange(params.dateFrom, params.dateTo, now);
    if (custom) {
      return {
        query: { period: DateRangePeriod.CUSTOM, ...custom },
        label:
          custom.dateFrom === custom.dateTo
            ? custom.dateFrom
            : `${custom.dateFrom} — ${custom.dateTo}`,
      };
    }
  }
  const p =
    params?.period &&
    params.period !== DateRangePeriod.CUSTOM &&
    Object.values(DateRangePeriod).includes(params.period)
      ? params.period
      : fallback;
  const range = resolveDateRange({ period: p }, now);
  const word = PERIOD_WORDS[p];
  if (!range) return { query: { period: p }, label: word };
  const a = businessDateOf(range.from);
  const b = businessDateOf(range.to);
  return {
    query: { period: p },
    label: a === b ? `${word} (${a})` : `${word} (${a} — ${b})`,
  };
}
