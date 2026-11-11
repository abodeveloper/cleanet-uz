/**
 * Haydovchi reysi — BITTA kunning rejasi (web va mobil ulashadi).
 *
 * Ilgari «Menga biriktirilgan» dagi hamma buyurtma bitta reys edi: ertangi
 * mijoz bugungi zanjirga qo'shilib, unga kechasi «~01:11 yetib borasiz»
 * chiqardi, «Optimal tartib» ham ertangini bugungilar orasiga qo'yardi.
 * Endi ro'yxat kun bo'yicha bo'limlarga ajraladi va taxmin, km, «Optimal
 * tartib», «Ulgurmaysiz» faqat BUGUNGI bo'limda (Onfleet / Routific /
 * Tookan — reys sanaga bog'langan).
 *
 * Qoida serverdagi `routeDayOf` (`common/utils/time-window.util.ts`) bilan
 * BIR XIL — guard solishtiradi: kelishilgan vaqt boshlanadigan Toshkent kuni;
 * o'tib ketgani — BUGUN (kechikkan, birinchi navbatdagi ish); vaqtsiz —
 * alohida, reysga kirmaydi.
 */
import { addDaysKey, businessDayKey, orderTimeWindow, type TimeWindowKind } from './time-window';

export type RouteDay = 'today' | 'tomorrow' | 'later' | 'unscheduled';

export const ROUTE_DAYS: RouteDay[] = ['today', 'tomorrow', 'later', 'unscheduled'];

/** Reys kuni 04:00 da almashadi — kechasi «01:00» shu kechaning ishi (server bilan bir xil). */
export const ROUTE_DAY_START_MINUTES = 4 * 60;

const routeDayKey = (d: Date) =>
  businessDayKey(new Date(d.getTime() - ROUTE_DAY_START_MINUTES * 60_000));

export function routeDayOf(
  at: string | Date | null | undefined,
  now: Date = new Date(),
  kind?: TimeWindowKind | null,
): RouteDay {
  if (!at) return 'unscheduled';
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return 'unscheduled';
  // «Kun davomida» va «… gacha» ning boshi 00:00 — soat emas, kun belgisi.
  const day = kind === 'day' || kind === 'until' ? businessDayKey(d) : routeDayKey(d);
  const today = routeDayKey(now);
  if (day <= today) return 'today';
  return day === addDaysKey(today, 1) ? 'tomorrow' : 'later';
}

type WindowedTask = Parameters<typeof orderTimeWindow>[0] & { id: string };

/** Buyurtmaning reys kuni — o'sha bosqichning kelishilgan vaqtidan. */
export function taskRouteDay(
  task: WindowedTask,
  phase: 'pickup' | 'delivery',
  now: Date = new Date(),
): RouteDay {
  const w = orderTimeWindow(task, phase);
  return routeDayOf(w.at, now, w.kind);
}

/**
 * Ro'yxatni bo'limlarga ajratadi — har bo'lim ichida KELGAN tartib saqlanadi
 * (reys tartibi, navbat qoidasi). Bo'sh bo'lim qaytarilmaydi.
 */
export function groupByRouteDay<T extends WindowedTask>(
  tasks: T[],
  phase: 'pickup' | 'delivery',
  now: Date = new Date(),
): { day: RouteDay; tasks: T[] }[] {
  const by = new Map<RouteDay, T[]>(ROUTE_DAYS.map((d) => [d, []]));
  for (const task of tasks) by.get(taskRouteDay(task, phase, now))!.push(task);
  return ROUTE_DAYS.map((day) => ({ day, tasks: by.get(day)! })).filter(
    (g) => g.tasks.length > 0,
  );
}
