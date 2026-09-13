/**
 * Frontend sana oralig‘i — backend `date-range.util.ts` bilan bir xil
 * biznes mintaqasi (Asia/Tashkent, UTC+5).
 */

const BUSINESS_UTC_OFFSET_MINUTES = 5 * 60;
const OFFSET_MS = BUSINESS_UTC_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DateRangeBounds {
  from: string; // YYYY-MM-DD
  to: string;
}

function toBusinessWallClock(instant: Date): Date {
  return new Date(instant.getTime() + OFFSET_MS);
}

function ymdFromParts(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function addCalendarDays(
  year: number,
  month: number,
  day: number,
  delta: number,
): { y: number; m: number; d: number } {
  const utc = Date.UTC(year, month, day) + delta * DAY_MS;
  const dt = new Date(utc);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
}

function wallYmd(instant: Date): string {
  const wall = toBusinessWallClock(instant);
  return ymdFromParts(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
}

/**
 * Period → aniq kalendar oralig‘i (YYYY-MM-DD).
 * Filtr yo‘q bo‘lsa null.
 */
export function resolveDateRangeBounds(
  value: { period: string; dateFrom?: string; dateTo?: string },
  now: Date = new Date(),
): DateRangeBounds | null {
  if (!value.period) return null;

  if (value.period === 'custom') {
    if (value.dateFrom && value.dateTo) {
      return { from: value.dateFrom, to: value.dateTo };
    }
    return null;
  }

  const wall = toBusinessWallClock(now);
  const y = wall.getUTCFullYear();
  const m = wall.getUTCMonth();
  const d = wall.getUTCDate();
  const today = ymdFromParts(y, m, d);

  switch (value.period) {
    case 'today':
      return { from: today, to: today };

    case 'yesterday': {
      const p = addCalendarDays(y, m, d, -1);
      const ymd = ymdFromParts(p.y, p.m, p.d);
      return { from: ymd, to: ymd };
    }

    case 'last7': {
      const p = addCalendarDays(y, m, d, -6);
      return { from: ymdFromParts(p.y, p.m, p.d), to: today };
    }

    case 'last30': {
      const p = addCalendarDays(y, m, d, -29);
      return { from: ymdFromParts(p.y, p.m, p.d), to: today };
    }

    case 'thisWeek': {
      const sinceMonday = (wall.getUTCDay() + 6) % 7;
      const p = addCalendarDays(y, m, d, -sinceMonday);
      return { from: ymdFromParts(p.y, p.m, p.d), to: today };
    }

    case 'lastWeek': {
      const sinceMonday = (wall.getUTCDay() + 6) % 7;
      const thisMonday = addCalendarDays(y, m, d, -sinceMonday);
      const lastSunday = addCalendarDays(thisMonday.y, thisMonday.m, thisMonday.d, -1);
      const lastMonday = addCalendarDays(thisMonday.y, thisMonday.m, thisMonday.d, -7);
      return {
        from: ymdFromParts(lastMonday.y, lastMonday.m, lastMonday.d),
        to: ymdFromParts(lastSunday.y, lastSunday.m, lastSunday.d),
      };
    }

    case 'thisMonth':
      return { from: ymdFromParts(y, m, 1), to: today };

    case 'lastMonth': {
      const firstThis = Date.UTC(y, m, 1);
      const lastPrev = new Date(firstThis - DAY_MS);
      return {
        from: ymdFromParts(lastPrev.getUTCFullYear(), lastPrev.getUTCMonth(), 1),
        to: ymdFromParts(
          lastPrev.getUTCFullYear(),
          lastPrev.getUTCMonth(),
          lastPrev.getUTCDate(),
        ),
      };
    }

    case 'thisYear':
      return { from: ymdFromParts(y, 0, 1), to: today };

    default:
      return null;
  }
}

/** UI uchun ixcham oraliq: `12.07 — 18.07.2026` */
export function formatDateRangeBounds(bounds: DateRangeBounds): string {
  const [fy, fm, fd] = bounds.from.split('-');
  const [ty, tm, td] = bounds.to.split('-');
  if (bounds.from === bounds.to) return `${fd}.${fm}.${fy}`;
  if (fy === ty) return `${fd}.${fm} — ${td}.${tm}.${ty}`;
  return `${fd}.${fm}.${fy} — ${td}.${tm}.${ty}`;
}

/** Toolbar trigger: `02.08.2026` */
export function formatShortYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-');
  return `${d}.${m}.${y}`;
}

/** Test / debug: biznes kalendarida bugungi YMD */
export function businessTodayYmd(now: Date = new Date()): string {
  return wallYmd(now);
}

/**
 * Instant (ISO yoki Date) berilgan oraliqqa tushadimi?
 * Filtr yo‘q (`bounds === null`) — har doim true.
 * Taqqoslash Toshkent kalendar kuni bo‘yicha.
 */
export function isInstantInDateRangeBounds(
  instant: string | Date,
  bounds: DateRangeBounds | null,
): boolean {
  if (!bounds) return true;
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return false;
  const ymd = wallYmd(date);
  return ymd >= bounds.from && ymd <= bounds.to;
}
