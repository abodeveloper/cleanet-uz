import type { DataSource, EntityManager } from 'typeorm';
import { OrderFulfillmentMode, OrderLifecycleStatus } from '../enums';
import type { DateRange } from './date-range.util';
import { windowDeadlineSql } from './time-window.util';

export type VisitPunctuality = { visits: number; onTime: number; late: number };

/**
 * Haydovchilar mijozga kelishilgan vaqtda bordimi. Tashrif VAQTI TUGAGAN kunga
 * yoziladi («vaqtida tayyor» bilan bir tamoyil, `due-orders.util`): hali
 * borilmagani ham kechikkan. Faqat bajarilganini sanaganda eng yomon tashrif
 * foizdan tushib qolardi. Kelishilgan vaqti yo'q yoki bekor bo'lgani kirmaydi.
 */
export async function visitPunctuality(
  db: DataSource | EntityManager,
  companyId: string,
  range: DateRange,
  now = new Date(),
): Promise<VisitPunctuality> {
  const leg = (name: 'pickup' | 'delivery', done: string) =>
    `SELECT ${windowDeadlineSql(`${name}_scheduled_at`, `${name}_window_end`)} AS due, ${done} AS done
       FROM orders
      WHERE company_id = $1 AND ${name}_scheduled_at IS NOT NULL
        AND fulfillment_mode::text = '${OrderFulfillmentMode.WORKSHOP}'
        AND status::text <> '${OrderLifecycleStatus.CANCELLED}'`;
  const [r]: Record<string, string>[] = await db.query(
    `SELECT COUNT(*) AS visits, COUNT(*) FILTER (WHERE done <= due) AS on_time
       FROM (${leg('pickup', 'COALESCE(pickup_in_van_at, picked_up_at)')}
             UNION ALL
             ${leg('delivery', 'delivered_at')}) v
      WHERE due >= $2 AND due < $3`,
    [companyId, range.from, range.to < now ? range.to : now],
  );
  const visits = Number(r?.visits ?? 0) || 0;
  const onTime = Number(r?.on_time ?? 0) || 0;
  return { visits, onTime, late: visits - onTime };
}
