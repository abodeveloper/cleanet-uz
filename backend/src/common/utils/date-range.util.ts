import {
  DateRangePeriod,
  DateRangeQueryDto,
} from '../dto/date-range-query.dto';

/**
 * Biznes vaqt mintaqasi. Hozircha bitta hudud (O'zbekiston, UTC+5, DST yo'q),
 * shuning uchun qattiq belgilangan ofset yetarli. Keyinchalik company sozlamasiga
 * chiqarish oson bo'lishi uchun bitta joyda saqlanadi.
 */
export const BUSINESS_UTC_OFFSET_MINUTES = 5 * 60; // Asia/Tashkent

const OFFSET_MS = BUSINESS_UTC_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DateRange {
  from: Date;
  to: Date;
}

/** UTC instant'ni biznes mintaqasidagi "devor soati" ko'rinishiga o'giradi. */
function toBusinessWallClock(instant: Date): Date {
  return new Date(instant.getTime() + OFFSET_MS);
}

/** Biznes mintaqasidagi kalendar sanasidan (kun boshi) UTC instant hosil qiladi. */
function startOfBusinessDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - OFFSET_MS);
}

function endOfBusinessDay(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - OFFSET_MS);
}

/**
 * DateRangeQueryDto (period yoki custom dateFrom/dateTo) asosida UTC oraliqni
 * biznes vaqt mintaqasida hisoblaydi. Davr berilmasa null qaytaradi (filtr yo'q).
 */
export function resolveDateRange(
  query: DateRangeQueryDto,
  now: Date = new Date(),
): DateRange | null {
  if (!query.period) return null;

  if (query.period === DateRangePeriod.CUSTOM) {
    return resolveCustomRange(query.dateFrom, query.dateTo);
  }

  const wall = toBusinessWallClock(now);
  const y = wall.getUTCFullYear();
  const m = wall.getUTCMonth();
  const d = wall.getUTCDate();

  const todayStart = startOfBusinessDay(y, m, d);
  const todayEnd = endOfBusinessDay(y, m, d);

  switch (query.period) {
    case DateRangePeriod.TODAY:
      return { from: todayStart, to: todayEnd };

    case DateRangePeriod.YESTERDAY:
      return {
        from: new Date(todayStart.getTime() - DAY_MS),
        to: new Date(todayEnd.getTime() - DAY_MS),
      };

    case DateRangePeriod.LAST7:
      // Bugun va oldingi 6 kun
      return {
        from: new Date(todayStart.getTime() - 6 * DAY_MS),
        to: todayEnd,
      };

    case DateRangePeriod.LAST30:
      // Bugun va oldingi 29 kun
      return {
        from: new Date(todayStart.getTime() - 29 * DAY_MS),
        to: todayEnd,
      };

    case DateRangePeriod.THIS_WEEK: {
      // Hafta dushanbadan boshlanadi
      const sinceMonday = (wall.getUTCDay() + 6) % 7; // 0=Yak ... 6=Shan
      return {
        from: new Date(todayStart.getTime() - sinceMonday * DAY_MS),
        to: todayEnd,
      };
    }

    case DateRangePeriod.LAST_WEEK: {
      // O'tgan hafta: dushanba–yakshanba
      const sinceMonday = (wall.getUTCDay() + 6) % 7;
      const thisWeekStart = new Date(
        todayStart.getTime() - sinceMonday * DAY_MS,
      );
      return {
        from: new Date(thisWeekStart.getTime() - 7 * DAY_MS),
        to: new Date(thisWeekStart.getTime() - 1),
      };
    }

    case DateRangePeriod.THIS_MONTH:
      return { from: startOfBusinessDay(y, m, 1), to: todayEnd };

    case DateRangePeriod.LAST_MONTH:
      // O'tgan oyning 1-sanasidan oxirgi kunigacha
      return {
        from: startOfBusinessDay(y, m - 1, 1),
        to: new Date(startOfBusinessDay(y, m, 1).getTime() - 1),
      };

    case DateRangePeriod.THIS_YEAR:
      return { from: startOfBusinessDay(y, 0, 1), to: todayEnd };

    default:
      return null;
  }
}

function resolveCustomRange(
  dateFrom?: string,
  dateTo?: string,
): DateRange | null {
  const from = dateFrom ? parseBusinessDate(dateFrom, 'start') : null;
  const to = dateTo ? parseBusinessDate(dateTo, 'end') : null;
  if (!from && !to) return null;

  // Bir chekka berilmasa, ochiq oraliq sifatida keng chegara qo'yiladi
  return {
    from: from ?? new Date(0),
    to: to ?? new Date(8640000000000000),
  };
}

function parseBusinessDate(value: string, edge: 'start' | 'end'): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  return edge === 'start'
    ? startOfBusinessDay(y, m, d)
    : endOfBusinessDay(y, m, d);
}
