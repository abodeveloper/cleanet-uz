/**
 * Ta'til QOIDALARI — sof funksiyalar (owner 2026-12-30).
 *
 * - Haqni rahbar HAR ta'tilda o'zi tanlaydi, korxona sozlamasi emas.
 * - Haq to'lanmasa: «har kuni» maoshda ta'tilning HAR kalendar kuni
 *   yozilmaydi (yakshanba ham — bu maosh yakshanbaga ham yoziladi).
 * - Haq to'lansa: «faqat ishlagan kuni» maoshda ta'tildagi ISH kunlari
 *   qo'shiladi (dam olish kuniga u ishlaganda ham haq olmasdi).
 * - Kelgan kun ta'tildan ustun: odam ishlagan, kun oddiy kun bo'ladi.
 */
import { addDays, isWorkDay, type ResolvedSchedule } from './attendance-rules';

export const ATTENDANCE_LEAVE_KINDS = [
  'vacation',
  'sick',
  'permission',
] as const;
export type AttendanceLeaveKind = (typeof ATTENDANCE_LEAVE_KINDS)[number];

/** Bitta ta'til shundan uzun bo'lmaydi — yil xato yozilsa ushlanadi. */
export const ATTENDANCE_LEAVE_MAX_DAYS = 366;

export interface LeaveRange {
  kind: AttendanceLeaveKind;
  fromDate: string;
  toDate: string;
  paid: boolean | null;
}

/** Oraliqdagi hamma kun, ikkala chegara ham kiradi. */
export function daysOf(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length <= 800; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

export function leaveOn<T extends LeaveRange>(
  leaves: readonly T[],
  date: string,
): T | null {
  return leaves.find((l) => l.fromDate <= date && date <= l.toDate) ?? null;
}

/**
 * O'zgarish ENG ERTA qaysi kunga tegadi (yopilgan oyni himoya qilish
 * uchun). Izoh va sabab turi pulga tegmaydi — faqat kun va haq.
 */
export function firstChangedLeaveDay(
  before: LeaveRange | null,
  after: LeaveRange | null,
): string | null {
  const sign = (l: LeaveRange | null, d: string) =>
    l && l.fromDate <= d && d <= l.toDate ? String(l.paid) : '-';
  const from = [before?.fromDate, after?.fromDate]
    .filter((d): d is string => Boolean(d))
    .sort()[0];
  const to = [before?.toDate, after?.toDate]
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  if (!from || !to) return null;
  return (
    daysOf(from, to).find((d) => sign(before, d) !== sign(after, d)) ?? null
  );
}

/**
 * Ta'tildan keyin birinchi ish kuni: dam olish, bayram va ulanib ketgan
 * boshqa ta'til o'tkazib yuboriladi. Bir yilda topilmasa — `null`.
 */
export function returnDateOf(
  schedule: ResolvedSchedule,
  toDate: string,
  others: readonly LeaveRange[] = [],
): string | null {
  let d = addDays(toDate, 1);
  for (let i = 0; i < 400; i += 1, d = addDays(d, 1)) {
    if (isWorkDay(schedule, d) && !leaveOn(others, d)) return d;
  }
  return null;
}
