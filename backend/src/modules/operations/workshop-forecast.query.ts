import type { EntityManager } from 'typeorm';
import { addDays, workDateOf } from '../../common/settings/attendance-rules';
import {
  businessDayEndUtc,
  businessDayStartUtc,
} from '../../common/utils/business-time.util';
import { effectiveDeadline } from '../../common/utils/deadline-urgency.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import type { WorkshopPace } from '../../common/utils/workshop-pace.util';
import {
  FORECAST_MIN_DAYS,
  forecastDayOf,
  forecastDays,
  forecastLine,
  roomTodayOf,
  usualPerDay,
  type ForecastItem,
} from './workshop-forecast';
import { itemFactOf } from './workshop-item-facts';

const HISTORY_DAYS = 60;

type FinishedDay = { wash_line_id: string | null; day: string; n: number };

/**
 * Sahifa ham, menyu belgisi ham har bir necha soniyada so'raydi, ikki oylik tarix
 * esa shu orada o'zgarmaydi (`loadWorkshopPace` naqshi).
 */
const CACHE_MS = 5 * 60_000;
const cache = new Map<
  string,
  { at: number; day: number; rows: Promise<FinishedDay[]> }
>();
/** Faqat testlar uchun. */
export const forgetFinishedDays = () => cache.clear();

/** Bugungacha har kuni nechta buyum qadoqlangan, bo'lim bo'yicha. */
function finishedByDay(
  manager: EntityManager,
  companyId: string,
  now: Date,
): Promise<FinishedDay[]> {
  const until = businessDayStartUtc(now);
  const known = cache.get(companyId);
  if (known?.day === +until && Date.now() - known.at < CACHE_MS) {
    return known.rows;
  }
  const rows = readFinishedDays(manager, companyId, until);
  cache.set(companyId, { at: Date.now(), day: +until, rows });
  rows.catch(() => cache.delete(companyId));
  return rows;
}

// Jurnal ham: qayta yuvishga qaytgan buyumning `packaged_at` i tozalanadi.
const readFinishedDays = (
  manager: EntityManager,
  companyId: string,
  until: Date,
) =>
  manager.query<FinishedDay[]>(
    `SELECT s.wash_line_id, to_char(d.at + interval '5 hours', 'YYYY-MM-DD') AS day,
            COUNT(DISTINCT d.id)::int AS n
       FROM (SELECT id, packaged_at AS at FROM order_items
              WHERE company_id = $1 AND packaged_at >= $2 AND packaged_at < $3
             UNION ALL
             SELECT order_item_id, completed_at FROM order_item_work_logs
              WHERE company_id = $1 AND role = 'packager'
                AND completed_at >= $2 AND completed_at < $3) d
       JOIN order_items i ON i.id = d.id
       JOIN services s ON s.id = i.service_id
      GROUP BY 1, 2`,
    [companyId, addDaysAt(until, -HISTORY_DAYS), until],
  );
const addDaysAt = (at: Date, n: number) =>
  new Date(at.getTime() + n * 24 * 60 * 60_000);

/** Bo'limlar bo'yicha keyingi kunlar yuki: `lines` — sahifadagi qatorlar. */
export async function loadWorkshopForecast(
  manager: EntityManager,
  data: {
    companyId: string;
    now: Date;
    items: LiveItem[];
    pace: WorkshopPace;
    lines: { id: string; name: string | null }[];
    lineIdOf: (washLineId: string | null) => string;
    /** Bugun qadoqlangani: `workshopDoneToday`. */
    doneToday: {
      side: 'wash' | 'pack';
      count: number;
      service: { washLineId: string | null };
    }[];
  },
) {
  const { companyId, now, items, pace, lineIdOf } = data;
  const { clock } = pace;
  const today = workDateOf(now);
  const days = forecastDays(clock.calendar, today);
  const history = await finishedByDay(manager, companyId, now);

  const dayEnd = businessDayEndUtc(now);
  const lines = data.lines.map(({ id, name }) => {
    const perDay = new Map<string, number>();
    for (const h of history) {
      if (lineIdOf(h.wash_line_id) !== id) continue;
      perDay.set(h.day, (perDay.get(h.day) ?? 0) + h.n);
    }
    const usual = usualPerDay([...perDay.values()]);
    const done = data.doneToday
      .filter((d) => d.side === 'pack' && lineIdOf(d.service.washLineId) === id)
      .reduce((n, d) => n + d.count, 0);
    const own = items.flatMap((entry): ForecastItem[] => {
      const { item } = entry;
      if (lineIdOf(item.service?.washLineId ?? null) !== id) return [];
      const deadline = effectiveDeadline(item.order);
      const day = deadline && forecastDayOf(deadline, days, clock.calendar);
      if (day === null) return [];
      const { readyBy } = itemFactOf(item, entry, {
        order: item.order,
        pace,
        now,
        waiting: new Set(),
      });
      return [
        {
          day,
          kindName: entry.kindName,
          canToday: Boolean(readyBy && readyBy <= dayEnd),
        },
      ];
    });
    const room = usual === null ? 0 : roomTodayOf(clock, now, usual, done);
    return {
      id,
      name,
      usual,
      daysKnown: Math.min(perDay.size, FORECAST_MIN_DAYS),
      ...forecastLine(own, usual, room),
    };
  });
  return {
    days,
    /** Ertangi ustun haqiqatan ertami (juma kuni keyingisi — dushanba). */
    tomorrow: days[1] === addDays(today, 1),
    minDays: FORECAST_MIN_DAYS,
    lines,
  };
}
