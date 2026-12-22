import {
  addDays,
  atMinuteOf,
  resolveAttendanceRules,
  scheduledEndAt,
  workDateOf,
} from '../settings/attendance-rules';
import {
  isWorkingDate,
  workCalendarOf,
  type WorkCalendar,
} from '../settings/work-calendar';
import { workKey } from './service-addons.util';

/**
 * SEXNING ODATDAGI SUR'ATI: shu turdagi buyum shu ishda odatda qancha turadi.
 * «Uzoq turib qoldi» belgisi, «E'tibor kerak» va AI tekshiruvi — hammasi shundan.
 * Ilgari hamma buyumga bitta chegara edi (1,5 va 3 soat), AI esa 12–24 soat bilan
 * hisoblardi: bir buyum ekranda «qotgan», xulosada «joyida» edi (egasi, 2026-12-20).
 */

/** Korxonaning ish vaqti. Kiritilmagan bo'lsa — hamma soat sanaladi. */
export type WorkClock = {
  hours: { start: number; end: number } | null;
  calendar: WorkCalendar | null;
};

/**
 * Davomat STANDARTI (09:00–18:00) ishlatilmaydi: uni hech kim kiritmagan, tunda
 * ishlaydigan sexda esa signal jim bo'lib qolardi. Faqat saqlangan qiymat.
 */
export function workClockOf(storedAttendanceRules: unknown): WorkClock {
  const s = (storedAttendanceRules ?? {}) as Record<string, unknown>;
  const rules = resolveAttendanceRules(storedAttendanceRules);
  return {
    hours:
      s.workStart != null &&
      s.workEnd != null &&
      rules.workStart !== rules.workEnd
        ? { start: rules.workStart, end: rules.workEnd }
        : null,
    calendar: workCalendarOf(storedAttendanceRules),
  };
}

const MINUTE = 60_000;
/** Bundan uzoq kutish baribir «juda uzoq» — kunlarni cheksiz aylanmaymiz. */
const MAX_DAYS = 60;

/** Shu kunning ish oralig'i; dam olish kuni — `null`. Tungi smena ertasiga o'tadi. */
function shiftOf(clock: WorkClock, date: string): [number, number] | null {
  if (!isWorkingDate(clock.calendar, date)) return null;
  const { hours } = clock;
  return hours
    ? [
        atMinuteOf(date, hours.start).getTime(),
        scheduledEndAt(date, hours.start, hours.end).getTime(),
      ]
    : [
        atMinuteOf(date, 0).getTime(),
        atMinuteOf(addDays(date, 1), 0).getTime(),
      ];
}

/** Ikki payt orasidagi ISH daqiqalari: tun va dam olish kuni sanalmaydi. */
export function workMinutesBetween(
  clock: WorkClock,
  from: Date,
  to: Date,
): number {
  const a = from.getTime();
  const b = to.getTime();
  if (b <= a) return 0;
  if (!clock.hours && !clock.calendar) return Math.round((b - a) / MINUTE);
  const last = workDateOf(to);
  let sum = 0;
  // Bir kun oldindan: kechagi tungi smena bugun ertalab tugashi mumkin.
  let date = addDays(workDateOf(from), -1);
  const earliest = addDays(last, -MAX_DAYS);
  if (date < earliest) date = earliest;
  for (; date <= last; date = addDays(date, 1)) {
    const shift = shiftOf(clock, date);
    if (shift) {
      sum += Math.max(0, Math.min(b, shift[1]) - Math.max(a, shift[0]));
    }
  }
  return Math.round(sum / MINUTE);
}

/** Shuncha ish daqiqasi qachon tugaydi. */
export function addWorkMinutes(
  clock: WorkClock,
  from: Date,
  minutes: number,
): Date {
  let left = minutes * MINUTE;
  if (left <= 0 || (!clock.hours && !clock.calendar)) {
    return new Date(from.getTime() + Math.max(0, left));
  }
  let at = from.getTime();
  let date = addDays(workDateOf(from), -1);
  for (let i = 0; i < MAX_DAYS; i++, date = addDays(date, 1)) {
    const shift = shiftOf(clock, date);
    if (!shift || shift[1] <= at) continue;
    at = Math.max(at, shift[0]);
    if (at + left <= shift[1]) return new Date(at + left);
    left -= shift[1] - at;
    at = shift[1];
  }
  return new Date(at + left);
}

/**
 * Shuncha ish daqiqasi OLDIN — `addWorkMinutes` ning teskarisi. 0 daqiqada ham
 * payt ish vaqtiga tushiriladi: tungi 03:00 gacha boshlash — kechagi smena oxiri.
 */
export function subtractWorkMinutes(
  clock: WorkClock,
  to: Date,
  minutes: number,
): Date {
  let left = Math.max(0, minutes) * MINUTE;
  if (!clock.hours && !clock.calendar) return new Date(to.getTime() - left);
  let at = to.getTime();
  let date = workDateOf(to);
  for (let i = 0; i < MAX_DAYS; i++, date = addDays(date, -1)) {
    const shift = shiftOf(clock, date);
    if (!shift || shift[0] >= at) continue;
    at = Math.min(at, shift[1]);
    if (at - left >= shift[0]) return new Date(at - left);
    left -= at - shift[0];
    at = shift[0];
  }
  return new Date(at - left);
}

/** Qaysi ish: yuvish, quritish, qadoqlash yoki qo'shimcha ish (nomi bo'yicha — `id` har turda boshqa). */
export type PaceJob = 'wash' | 'pack' | 'dry' | `work:${string}`;
export const paceWork = (name: string): PaceJob => `work:${workKey(name)}`;

export type PaceStage = 'active' | 'waiting';

/** Tugagan bitta ish. Jamoada ishlangan buyum — BITTA namuna, odam soni emas. */
export type PaceSample = {
  itemId: string;
  kind: string;
  job: PaceJob;
  readyAt: Date | null;
  startedAt: Date;
  completedAt: Date;
};

/** Shuncha buyumdan kam bo'lsa «odatda» deyilmaydi. */
export const PACE_MIN_SAMPLES = 5;

export type WorkshopPace = {
  clock: WorkClock;
  /** Odatdagi daqiqa; tarix kam bo'lsa — `null`. */
  usual(kind: string, job: PaceJob, stage: PaceStage): number | null;
};

const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
};

/**
 * O'rtacha emas, MEDIANA: tugatish tugmasi bosilmay bir kecha turib qolgan bitta
 * buyum o'rtachani buzardi.
 */
export function buildWorkshopPace(
  clock: WorkClock,
  samples: PaceSample[],
): WorkshopPace {
  const values = new Map<string, number[]>();
  const add = (key: string, minutes: number) =>
    values.set(key, [...(values.get(key) ?? []), minutes]);
  const seen = new Set<string>();
  for (const s of samples) {
    const once = `${s.itemId}:${s.job}:${s.startedAt.getTime()}`;
    if (seen.has(once)) continue;
    seen.add(once);
    const key = `${s.kind}|${s.job}`;
    const work = workMinutesBetween(clock, s.startedAt, s.completedAt);
    // 0 — ish vaqtidan tashqarida qilingan yoki boshlamay turib belgilangan.
    if (work > 0) add(`${key}|active`, work);
    if (s.readyAt) {
      add(`${key}|waiting`, workMinutesBetween(clock, s.readyAt, s.startedAt));
    }
  }
  return {
    clock,
    usual: (kind, job, stage) => {
      const list = values.get(`${kind}|${job}|${stage}`);
      return list && list.length >= PACE_MIN_SAMPLES ? median(list) : null;
    },
  };
}

/** Tarix yo'q joyda: ishda 1,5 soat, navbatda 3 soat. */
export const STUCK_DEFAULT = { active: 90, waiting: 180 } as const;
/** Quritish joyida, lekin vaqti yozilmagan: shuncha daqiqadan keyin unutilgan. */
export const DRYING_FORGOTTEN = 24 * 60;

/**
 * Qachon «uzoq»: odatdagidan IKKI BAROBAR ko'p. Navbatda chegara 3 soatdan
 * oshmaydi — doim besh soat kutadigan dazmol «odatiy» bo'lib qolsa, signal aynan
 * kerak joyda jim turardi. Ishda esa oshishi mumkin: matras uzoqroq yuviladi.
 */
export function stuckLimit(stage: PaceStage, usual: number | null): number {
  if (usual === null) return STUCK_DEFAULT[stage];
  const [min, max] = stage === 'active' ? [30, 360] : [60, 180];
  return Math.min(max, Math.max(min, usual * 2));
}

/**
 * «Odatdagidan uzoq» — sexdagi yagona shart: jonli belgi (`itemDelay`) ham,
 * o'tgan hafta kechikish sababi (`lateReasonOf`) ham. `worked` — ISH daqiqalari.
 */
export const isTooLong = (
  worked: number,
  stage: PaceStage,
  usual: number | null,
): boolean => worked >= stuckLimit(stage, usual);
