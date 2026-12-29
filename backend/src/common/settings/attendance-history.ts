/**
 * Davomat sozlamasining TARIXI — «o'sha kuni qaysi jadval amal qilgan?».
 *
 * Kelmagan va dam olish kunlari bazada yozuv emas, hisoblanadi. Ilgari ular
 * BUGUNGI sozlama bilan hisoblanardi: ish kunlariga yakshanba qo'shilsa
 * o'tgan hamma yakshanba «kelmadi» bo'lar, davomat o'chirib yoqilsa eski
 * «kelmadi»lar yo'qolardi. Endi har o'zgarish kuni bilan yoziladi va o'tgan
 * kun O'Z kunining jadvali bilan baholanadi.
 *
 * Bayramlar bu yerda YO'Q: ular sanaga bog'langan, o'tgan sanani qo'shish —
 * rahbarning ataylab tuzatishi.
 *
 * Alohida jadval emas, jsonb: o'zgarish kamdan-kam, o'qish esa har doim
 * korxona yoki xodim bilan birga.
 */
import {
  resolveAttendanceRules,
  trackingStartDate,
  workDateOf,
  type AttendanceRules,
  type AttendanceUserSchedule,
} from './attendance-rules';

export type CompanyHours = Pick<
  AttendanceRules,
  'workStart' | 'workEnd' | 'graceMinutes' | 'workDays'
>;

export interface AttendanceHistory {
  /** `from` kunidan sanoq yoqilgan / o'chirilgan. */
  enabled?: { from: string; on: boolean }[];
  hours?: ({ from: string } & CompanyHours)[];
}

export type AttendanceUserHistory = {
  from: string;
  schedule: AttendanceUserSchedule | null;
}[];

/** Birinchi o'zgarishgacha amal qilgan qiymat shu sanadan yoziladi. */
const ALWAYS = '0001-01-01';
/** Ro'yxat cheksiz o'smasin; eng eskisi tushib qoladi. */
const MAX_ENTRIES = 200;

function entryOn<T extends { from: string }>(
  list: readonly T[] | null | undefined,
  date: string,
): T | null {
  let found: T | null = null;
  for (const e of list ?? []) if (e.from <= date) found = e;
  return found;
}

/** `from` kunidan keyingi yozuvlar o'rniga shu qiymat; o'sish tartibi saqlanadi. */
function put<T extends { from: string }>(list: readonly T[], entry: T): T[] {
  return [...list.filter((e) => e.from < entry.from), entry].slice(
    -MAX_ENTRIES,
  );
}

function hoursOf(rules: CompanyHours): CompanyHours {
  const { workStart, workEnd, graceMinutes, workDays } = rules;
  return { workStart, workEnd, graceMinutes, workDays: [...workDays] };
}

/** Korxona jadvali o'zgardi — bugundan. O'zgarmagan bo'lsa tarix ham o'zgarmaydi. */
export function withHoursChange(
  history: AttendanceHistory | null | undefined,
  storedBefore: unknown,
  storedAfter: unknown,
  now: Date,
): AttendanceHistory {
  const before = hoursOf(resolveAttendanceRules(storedBefore));
  const after = hoursOf(resolveAttendanceRules(storedAfter));
  if (JSON.stringify(before) === JSON.stringify(after)) return history ?? {};
  const list = history?.hours?.length
    ? history.hours
    : [{ from: ALWAYS, ...before }];
  return {
    ...history,
    hours: put(list, { from: workDateOf(now), ...after }),
  };
}

/** Shu kuni davomat sanalganmi. `enabledFrom` — tarixi yo'q (eski) korxona uchun. */
export function attendanceOn(
  history: AttendanceHistory | null | undefined,
  enabledFrom: string | null,
  date: string,
): boolean {
  if (history?.enabled?.length) {
    return entryOn(history.enabled, date)?.on === true;
  }
  return !enabledFrom || date >= enabledFrom;
}

/**
 * Davomat yoqildi yoki o'chirildi. O'chirilgan kun sanalmaydi; ish
 * boshlangach yoqilsa sanoq ertadan (`trackingStartDate`). Bir kunning
 * ichida adashib o'chirib yoqilsa kun yo'qolmaydi.
 */
export function withEnabledChange(input: {
  history: AttendanceHistory | null | undefined;
  /** O'zgarishdan OLDINGI yoqilgan vaqt (tarixi yo'q korxona uchun asos). */
  enabledAt: Date | null;
  wasOn: boolean;
  on: boolean;
  rules: AttendanceRules;
  now: Date;
}): AttendanceHistory {
  const { history, enabledAt, wasOn, on, rules, now } = input;
  const today = workDateOf(now);
  const base = history?.enabled?.length
    ? history.enabled
    : wasOn
      ? [
          {
            from: enabledAt ? trackingStartDate(enabledAt, rules) : ALWAYS,
            on: true,
          },
        ]
      : [];
  if (!on)
    return { ...history, enabled: put(base, { from: today, on: false }) };
  const yesterday = workDateOf(new Date(now.getTime() - 24 * 60 * 60_000));
  const from = entryOn(base, yesterday)?.on
    ? today
    : trackingStartDate(now, rules);
  return { ...history, enabled: put(base, { from, on: true }) };
}

/** Shu kunda amal qilgan qoidalar (ish vaqti va kunlari — o'sha kunniki). */
export function rulesOn(
  history: AttendanceHistory | null | undefined,
  rules: AttendanceRules,
  date: string,
): AttendanceRules {
  const e = entryOn(history?.hours, date);
  return e ? { ...rules, ...hoursOf(e) } : rules;
}

/** Xodimning shaxsiy jadvali o'zgardi — bugundan. */
export function withUserScheduleChange(
  history: AttendanceUserHistory | null | undefined,
  before: AttendanceUserSchedule | null,
  after: AttendanceUserSchedule | null,
  now: Date,
): AttendanceUserHistory {
  if (JSON.stringify(before) === JSON.stringify(after)) return history ?? [];
  const list = history?.length ? history : [{ from: ALWAYS, schedule: before }];
  return put(list, { from: workDateOf(now), schedule: after });
}

export function userScheduleOn(
  history: AttendanceUserHistory | null | undefined,
  current: AttendanceUserSchedule | null | undefined,
  date: string,
): AttendanceUserSchedule | null {
  const e = entryOn(history, date);
  return e ? e.schedule : (current ?? null);
}

/**
 * Taxtaga: shu kun atrofida sanoq qachondan. Sanalmaydigan kunda — keyingi
 * boshlanish («sanoq ertadan boshlanadi»), aks holda eng birinchisi.
 */
export function trackingFromFor(
  history: AttendanceHistory | null | undefined,
  enabledFrom: string | null,
  date: string,
): string | null {
  const starts = (history?.enabled ?? []).filter((e) => e.on);
  if (!starts.length) return enabledFrom;
  if (attendanceOn(history, enabledFrom, date)) return starts[0].from;
  return (starts.find((e) => e.from > date) ?? starts[0]).from;
}
