import type { EntityManager } from 'typeorm';
import { addDays, atMinuteOf, workDateOf } from '../../common/settings/attendance-rules';
import { driverPresence, type DriverPresence } from './logistics-rules';

/**
 * Korxona haydovchilarining BUGUNGI holati — logistika taxtasi bilan BIR
 * qoida (`driverPresence`), lekin bitta yengil so'rovda: navbat xabari va
 * avtomatik taqsimlash «kim ishda?» deb so'raydi, butun taxtani qurmaydi.
 * Oddiy funksiya (Nest servisi emas) — bildirishnoma moduli operatsiyalar
 * modulini import qila olmaydi (aylana bo'lardi).
 */
export async function driverPresenceMap(
  manager: EntityManager,
  companyId: string,
  now: Date = new Date(),
): Promise<Map<string, DriverPresence>> {
  const workDate = workDateOf(now);
  const dayStart = atMinuteOf(workDate, 0);
  const dayEnd = atMinuteOf(addDays(workDate, 1), 0);
  const rows: Array<{
    id: string;
    check_in: Date | null;
    check_out: Date | null;
    vehicle_open: boolean;
    last_activity: Date | null;
    day_ended: Date | null;
    on_hand: number;
  }> = await manager.query(
    `SELECT u.id,
            ar.check_in_at AS check_in,
            ar.check_out_at AS check_out,
            EXISTS (SELECT 1 FROM vehicle_assignments va
                     WHERE va.company_id = u.company_id AND va.driver_id = u.id
                       AND va.ended_at IS NULL) AS vehicle_open,
            (SELECT MAX(l.created_at) AT TIME ZONE current_setting('TimeZone')
               FROM order_activity_logs l
              WHERE l.company_id = u.company_id AND l.performed_by_id = u.id
                AND l.created_at >= ($3::timestamptz AT TIME ZONE current_setting('TimeZone'))
                AND l.created_at < ($4::timestamptz AT TIME ZONE current_setting('TimeZone'))
            ) AS last_activity,
            (SELECT MAX(t.ended_at) FROM driver_trips t
              WHERE t.company_id = u.company_id AND t.driver_id = u.id
                AND t.ended_at >= $3 AND t.end_reason IN ('checkout', 'released')
            ) AS day_ended,
            (SELECT COUNT(*)::int FROM orders o
              WHERE o.company_id = u.company_id
                AND ((o.driver_id = u.id AND o.status = 'in_transit')
                  OR (o.delivery_driver_id = u.id AND o.workshop_released_at IS NOT NULL
                      AND o.delivered_at IS NULL))
            ) AS on_hand
       FROM users u
       LEFT JOIN attendance_records ar
              ON ar.company_id = u.company_id AND ar.user_id = u.id AND ar.work_date = $2
      WHERE u.company_id = $1 AND u.role = 'driver' AND u.is_active = true`,
    [companyId, workDate, dayStart.toISOString(), dayEnd.toISOString()],
  );
  const out = new Map<string, DriverPresence>();
  for (const r of rows) {
    const { presence } = driverPresence({
      checkedInAt: r.check_in ? new Date(r.check_in) : null,
      checkedOutAt: r.check_out ? new Date(r.check_out) : null,
      vehicleOpen: r.vehicle_open === true,
      activityToday: !!r.last_activity,
      onHand: Number(r.on_hand) || 0,
      dayEndedAt: r.day_ended ? new Date(r.day_ended) : null,
      lastActivityAt: r.last_activity ? new Date(r.last_activity) : null,
    });
    out.set(r.id, presence);
  }
  return out;
}

/**
 * Navbat xabarini oladiganlar: bugun ishdagi haydovchilar. Hali hech kim
 * ishga chiqmagan bo'lsa (erta tong) — hammasi, aks holda yangi buyurtma
 * haqida hech kim bilmasdi.
 */
export async function poolNotifyDriverIds(
  manager: EntityManager,
  companyId: string,
  allDriverIds: string[],
): Promise<string[]> {
  const presence = await driverPresenceMap(manager, companyId);
  const working = allDriverIds.filter((id) => presence.get(id) === 'working');
  return working.length ? working : allDriverIds;
}
