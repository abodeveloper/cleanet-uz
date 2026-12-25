/** Bayram qori sozlamasi — backend `common/settings/snow-mode.ts` bilan bir shakl. */
export interface SnowMode {
  enabled: boolean;
  /** Yilsiz sana, `MM-DD`. */
  from: string;
  to: string;
}

/** 29-fevral ham tanlanadi: davr har yili takrorlanadi. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const pad = (n: number) => String(n).padStart(2, '0');

export function daysInMonth(month: number): number {
  return MONTH_DAYS[month - 1] ?? 31;
}

/** `12-25` → `{month: 12, day: 25}`. */
export function parseMonthDay(value: string): { month: number; day: number } {
  const [month, day] = value.split('-').map(Number);
  return { month: month || 1, day: day || 1 };
}

/** Oy qisqaroq bo'lsa kun oxirgisiga tushadi: 31-dekabrdan noyabrga o'tsa 30-noyabr. */
export function toMonthDay(month: number, day: number): string {
  return `${pad(month)}-${pad(Math.min(day, daysInMonth(month)))}`;
}
