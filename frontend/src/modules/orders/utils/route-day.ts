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
import { addDaysKey, businessDayKey, orderTimeWindow } from './time-window';

export type RouteDay = 'today' | 'tomorrow' | 'later' | 'unscheduled';

export const ROUTE_DAYS: RouteDay[] = ['today', 'tomorrow', 'later', 'unscheduled'];

export function routeDayOf(at: string | Date | null | undefined, now: Date = new Date()): RouteDay {
  if (!at) return 'unscheduled';
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return 'unscheduled';
  const day = businessDayKey(d);
  const today = businessDayKey(now);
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
  return routeDayOf(orderTimeWindow(task, phase).at, now);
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
