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
 * Qiymat qaysi BIZNES KUNIGA tegishli ekanini aniqlaydi va o'sha kunning
 * chetini (Toshkent 00:00:00.000 / 23:59:59.999) UTC da qaytaradi.
 *
 * Uch xil kirish bo'lishi mumkin va uchalasi ham BITTA savolga keladi —
 * «foydalanuvchi qaysi kunni tanlagan?»:
 *  - `2026-09-19`            — kalendar kun (afzal shakl);
 *  - `2026-09-19T23:59:59`   — mintaqasiz satr (eski mijoz). Soat E'TIBORGA
 *                              OLINMAYDI: u mijoz o'ylab qo'shgan kun oxiri,
 *                              mintaqa emas. Aynan shu satr `new Date()` bilan
 *                              o'qilgani uchun davr 5 soatga surilgan edi;
 *  - `2026-09-19T18:59:59Z`  — haqiqiy instant: Toshkent devor soatiga
 *                              o'tkazilib, o'sha kun olinadi.
 *
 * Yaroqsiz qiymatda `null`.
 */
export function businessDayEdge(
  value: string | Date,
  edge: 'start' | 'end',
): Date | null {
  const pick = (y: number, m: number, d: number) =>
    edge === 'start'
      ? startOfBusinessDay(y, m, d)
      : endOfBusinessDay(y, m, d);

  if (typeof value === 'string') {
    // Mintaqa BELGISIZ shakl (kun, yoki kun + soat) — kun to'g'ridan-to'g'ri olinadi.
    const naive =
      /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.exec(
        value,
      );
    if (naive) {
      return pick(Number(naive[1]), Number(naive[2]) - 1, Number(naive[3]));
    }
  }

  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const wall = toBusinessWallClock(instant);
  return pick(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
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

/**
 * Taqqoslash uchun oldingi teng davr. Davr hali TUGAMAGAN bo'lsa undan faqat
 * shu paytgacha o'tgan qismi olinadi: chorshanbada to'lov haftasi (dushanba–
 * yakshanba) oldingi TO'LIQ hafta bilan solishtirilib, yaxshi ishlagan xodimga
 * qizil «−57%» chiqardi (2026-12-23). Rad etilgani — foizni davr tugaguncha
 * yashirish: xodim va rahbar o'sishni aynan hafta ichida ko'rmoqchi.
 */
export function previousDateRange(
  range: DateRange,
  now: Date = new Date(),
): DateRange {
  const start = range.from.getTime();
  const span = range.to.getTime() - start;
  const from = start - span - 1;
  const running = now >= range.from && now < range.to;
  return {
    from: new Date(from),
    to: new Date(running ? from + (now.getTime() - start) : start - 1),
  };
}
