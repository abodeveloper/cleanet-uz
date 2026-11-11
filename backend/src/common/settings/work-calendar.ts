import {
  isoWeekdayOf,
  resolveAttendanceRules,
  type AttendanceHoliday,
} from './attendance-rules';

/**
 * SEXNING ISH KALENDARI — hafta ish kunlari va bayramlar.
 *
 * Yagona manba — `companies.attendance_rules` (`workDays`, `holidays`):
 * davomat ham, tayyor bo'lish muddati ham SHU ma'lumotni o'qiydi. Ikkinchi
 * kalendar ochilsa ikkalasi bir-biridan farq qilib ketardi.
 *
 * `null` — korxona ish kunlarini HECH QACHON kiritmagan: muddat bugungidek
 * oddiy kalendar kuni bilan sanaladi («defaultlar bugungi xatti-harakat»).
 * Aks holda yakshanba ham ishlaydigan, davomatni sozlamagan korxonaning
 * muddatlari davomat standarti (Du–Sha) tufayli jimgina cho'zilardi.
 *
 * Kalendar faqat AVTOMATIK hisobga ta'sir qiladi: mijoz bilan qo'lda
 * kelishilgan sana (`promise_manual`) istalgan kun — bayram ham — bo'la
 * oladi, ishni ham hech narsa to'smaydi.
 */
export interface WorkCalendar {
  /** 1 = dushanba … 7 = yakshanba. */
  workDays: number[];
  /** `YYYY-MM-DD`. */
  holidays: string[];
}

export function workCalendarOf(
  storedAttendanceRules: unknown,
): WorkCalendar | null {
  const s =
    storedAttendanceRules && typeof storedAttendanceRules === 'object'
      ? (storedAttendanceRules as Record<string, unknown>)
      : {};
  const hasDays = Array.isArray(s.workDays) && s.workDays.length > 0;
  const hasHolidays = Array.isArray(s.holidays) && s.holidays.length > 0;
  if (!hasDays && !hasHolidays) return null;
  const rules = resolveAttendanceRules(s);
  return {
    workDays: hasDays ? rules.workDays : [1, 2, 3, 4, 5, 6, 7],
    holidays: rules.holidays.map((h) => h.date),
  };
}

/** Shu biznes kuni (`YYYY-MM-DD`) sexda ish kunimi. Kalendar yo'q — har kun. */
export function isWorkingDate(cal: WorkCalendar | null, date: string): boolean {
  if (!cal) return true;
  if (cal.holidays.includes(date)) return false;
  return cal.workDays.includes(isoWeekdayOf(date));
}

/** `YYYY-MM-DD` + n kun. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Shu kundan (o'zi ham) boshlab birinchi ish kuni. */
export function firstWorkingDateFrom(
  cal: WorkCalendar | null,
  date: string,
): string {
  let d = date;
  // Ikki yildan ortiq dam olish bo'lmaydi — buzilgan sozlamada cheksiz aylanmasin.
  for (let i = 0; i < 800 && !isWorkingDate(cal, d); i++) d = addDays(d, 1);
  return d;
}

/**
 * Kalendarni saqlangan davomat qoidasiga YOZADI — faqat `workDays` va
 * `holidays`, qolgan davomat qoidalari tegilmaydi (`withWorkshopLocation`
 * naqshi: «Muddat va eslatma» dagi karta davomat sozlamasini bosmasin).
 */
export function withWorkCalendar(
  stored: unknown,
  input: unknown,
): Record<string, unknown> {
  const s =
    stored && typeof stored === 'object'
      ? { ...(stored as Record<string, unknown>) }
      : {};
  const v =
    input && typeof input === 'object'
      ? (input as Record<string, unknown>)
      : {};
  const clean = resolveAttendanceRules({
    workDays: v.workDays,
    holidays: v.holidays,
  });
  if (Array.isArray(v.workDays)) s.workDays = clean.workDays;
  if (Array.isArray(v.holidays)) s.holidays = clean.holidays;
  return s;
}

/** Ekranga: korxona kiritgan kalendar (yoki `null`) va bayram nomlari. */
export function workCalendarView(storedAttendanceRules: unknown): {
  workDays: number[];
  holidays: AttendanceHoliday[];
  configured: boolean;
} {
  const cal = workCalendarOf(storedAttendanceRules);
  const rules = resolveAttendanceRules(storedAttendanceRules);
  return {
    workDays: cal?.workDays ?? [1, 2, 3, 4, 5, 6, 7],
    holidays: rules.holidays,
    configured: cal !== null,
  };
}
