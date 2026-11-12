import type { DataSource, EntityManager } from 'typeorm';
import { UserRole } from '../../common/enums';
import {
  atMinuteOf,
  isAttendanceTracked,
  isWorkDay,
  resolveAttendanceRules,
  resolveSchedule,
  workDateOf,
  type AttendanceUserSchedule,
} from '../../common/settings/attendance-rules';
import { hasFixedHours } from '../../common/settings/dispatch-rules';
import { ROUTE_DAY_START_MINUTES } from '../../common/utils/time-window.util';
import { Company } from '../../entities/company.entity';
import { dutyDateOf } from '../driver-tracking/driver-duty';

/**
 * Haydovchining BUGUNGI ishi haqidagi so'rovlar — taqsimlash (`OrderDispatchService`)
 * ham, ish kuni ekrani (`DriverDutyService`) ham shu yerdan o'qiydi, ikki xil
 * «bugun» bo'lmasin.
 */
export type DispatchDb = DataSource | EntityManager;

/**
 * Haydovchi ish kunining boshi — 04:00 (`dutyDateOf` bilan bir chegara):
 * yarim tundan keyingi ish kechagi kunning davomi. «Bugun bajargani»,
 * «mashina to'la» va sexga qaytish shu kun ichida sanaladi.
 */
export function dutyDayStart(now: Date): Date {
  return atMinuteOf(dutyDateOf(now), ROUTE_DAY_START_MINUTES);
}

/** Bugun bajarilgan ish: mijozdan olingan va yetkazilgan buyurtmalar. */
export async function doneToday(
  db: DispatchDb,
  companyId: string,
  ids: string[],
  now: Date,
) {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const dayStart = dutyDayStart(now).toISOString();
  const rows: { id: string; n: number }[] = await db.query(
    `SELECT id, SUM(n)::int AS n FROM (
       SELECT driver_id AS id, COUNT(*) AS n FROM orders
        WHERE company_id = $1 AND driver_id = ANY($2::uuid[]) AND pickup_in_van_at >= $3
        GROUP BY driver_id
       UNION ALL
       SELECT delivery_driver_id, COUNT(*) FROM orders
        WHERE company_id = $1 AND delivery_driver_id = ANY($2::uuid[]) AND delivered_at >= $3
        GROUP BY delivery_driver_id
     ) x GROUP BY id`,
    [companyId, ids, dayStart],
  );
  for (const r of rows) out.set(r.id, Number(r.n) || 0);
  return out;
}

/**
 * Bugun jadval bo'yicha ishlaydigan haydovchilarning ish tugashi: maoshi
 * oylik/kunlik (`hasFixedHours`) va davomat jadvali bor. Davomat o'chiq,
 * dam olish kuni yoki tungi smenada ro'yxatda YO'Q — taxmin qilinmaydi.
 */
export async function shiftEnds(
  db: DispatchDb,
  companyId: string,
  ids: string[],
  now: Date,
) {
  const out = new Map<string, Date>();
  if (!ids.length) return out;
  const company = await db.getRepository(Company).findOne({
    where: { id: companyId },
    select: ['id', 'attendanceEnabled', 'attendanceRules'],
  });
  if (company?.attendanceEnabled !== true) return out;
  const rows: {
    id: string;
    role: UserRole;
    attendance_schedule: AttendanceUserSchedule | null;
    wage_type: string | null;
    configured_at: Date | null;
  }[] = await db.query(
    `SELECT u.id, u.role, u.attendance_schedule, p.wage_type::text AS wage_type, p.configured_at
       FROM users u
       LEFT JOIN compensation_plans p ON p.worker_id = u.id
      WHERE u.company_id = $1 AND u.id = ANY($2::uuid[])`,
    [companyId, ids],
  );
  const rules = resolveAttendanceRules(company.attendanceRules);
  const workDate = workDateOf(now);
  for (const r of rows) {
    if (!hasFixedHours(r.wage_type, r.configured_at != null)) continue;
    if (!isAttendanceTracked(r.role, r.attendance_schedule)) continue;
    const schedule = resolveSchedule(rules, r.attendance_schedule);
    if (
      !isWorkDay(schedule, workDate) ||
      schedule.workEnd <= schedule.workStart
    )
      continue;
    out.set(r.id, atMinuteOf(workDate, schedule.workEnd));
  }
  return out;
}
