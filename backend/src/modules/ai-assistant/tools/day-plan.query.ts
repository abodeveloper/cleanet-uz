import type { DataSource, EntityManager } from 'typeorm';
import type { TimeWindowKind } from '../../../common/utils/time-window.util';

/**
 * Bir KUNNING rejasi: olib kelish, yetkazish va joyiga borish — kelishilgan
 * vaqt bo'yicha (Toshkent kuni). Chatdagi `day_plan` ham, kunlik hisobot ham
 * shundan o'qiydi: ikki joyda ikki xil son chiqmasin.
 *
 * Mijoz o'zi olib keladigan / olib ketadigani REJA emas — haydovchi bormaydi.
 */
export type PlanLeg = 'pickup' | 'delivery' | 'visit';
export type PlanRow = {
  id: string;
  order_number: number;
  leg: PlanLeg;
  at: Date;
  window_end: Date | null;
  window_kind: TimeWindowKind | null;
  done: boolean;
  customer: string | null;
  address: string | null;
  staff: string | null;
  staff_id: string | null;
};

const leg = (o: {
  leg: PlanLeg;
  at: string;
  end: string;
  kind: string;
  done: string;
  staff: string;
  where: string;
}) => `
  SELECT o.id, o.order_number, '${o.leg}' AS leg, ${o.at} AS at,
         ${o.end} AS window_end, ${o.kind} AS window_kind, ${o.done} AS done,
         c.full_name AS customer, COALESCE(o.service_address, c.address) AS address,
         u.full_name AS staff, u.id AS staff_id
    FROM orders o
    LEFT JOIN customers c ON c.id = o.customer_id
    LEFT JOIN users u ON u.id = ${o.staff}
   WHERE o.company_id = $1 AND o.status::text <> 'cancelled' AND ${o.where}
     AND (${o.at} AT TIME ZONE 'Asia/Tashkent')::date = $2::date`;

const SQL = [
  leg({
    leg: 'pickup',
    at: 'o.pickup_scheduled_at',
    end: 'o.pickup_window_end',
    kind: 'o.pickup_window_kind',
    done: 'o.picked_up_at IS NOT NULL',
    staff: 'o.driver_id',
    where: `o.fulfillment_mode = 'workshop' AND o.pickup_mode = 'driver'`,
  }),
  leg({
    leg: 'delivery',
    at: 'o.delivery_scheduled_at',
    end: 'o.delivery_window_end',
    kind: 'o.delivery_window_kind',
    done: `(o.delivered_at IS NOT NULL OR o.status::text = 'completed')`,
    staff: 'o.delivery_driver_id',
    where: `o.fulfillment_mode = 'workshop' AND o.delivery_mode = 'driver'`,
  }),
  leg({
    leg: 'visit',
    at: 'o.on_site_scheduled_at',
    end: 'NULL::timestamptz',
    kind: 'NULL::text',
    done: `(o.completed_at IS NOT NULL OR o.status::text = 'completed')`,
    staff: 'o.on_site_washer_id',
    where: `o.fulfillment_mode = 'on_site'`,
  }),
].join('\n  UNION ALL');

export function loadDayPlan(
  db: DataSource | EntityManager,
  companyId: string,
  day: string,
): Promise<PlanRow[]> {
  return db.query(`SELECT * FROM (${SQL}) p ORDER BY p.at, p.order_number`, [
    companyId,
    day,
  ]);
}

/** Bajarilmaganlari — turlari bo'yicha. */
export function planCounts(rows: PlanRow[]) {
  const left = (l: PlanLeg) =>
    rows.filter((r) => r.leg === l && !r.done).length;
  return {
    pickups: left('pickup'),
    deliveries: left('delivery'),
    visits: left('visit'),
    done: rows.filter((r) => r.done).length,
  };
}
