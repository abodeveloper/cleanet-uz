/** Kalendar katagi hisoblari — YYYY-MM-DD satrlar bilan (mintaqa siljishisiz). */

export interface CalendarMonth {
  year: number;
  /** 0–11 */
  month: number;
}

export function toYmd(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

export function addDaysYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  return toYmd(year, month - 1, day + days);
}

export function monthOfYmd(ymd: string): CalendarMonth {
  const [year, month] = ymd.split('-').map(Number);
  return { year, month: month - 1 };
}

export function shiftMonth({ year, month }: CalendarMonth, delta: number): CalendarMonth {
  const date = new Date(Date.UTC(year, month + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

/** Oy kunlari, dushanbadan; oldidagi bo'sh kataklar — `null`. */
export function monthCells({ year, month }: CalendarMonth): (string | null)[] {
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) => toYmd(year, month, i + 1)),
  ];
}

export interface RangeDraft {
  from: string;
  to: string;
}

/**
 * Kun bosilganda oraliq: birinchi bosish — boshlanish, ikkinchisi — tugash.
 * Teskari bosilsa (avval 18, keyin 15) o'rni almashadi; tayyor oraliq
 * ustiga bosish yangisini boshlaydi.
 */
export function nextRange(draft: RangeDraft, day: string): RangeDraft {
  if (!draft.from || draft.to) return { from: day, to: '' };
  return day < draft.from
    ? { from: day, to: draft.from }
    : { from: draft.from, to: day };
}
