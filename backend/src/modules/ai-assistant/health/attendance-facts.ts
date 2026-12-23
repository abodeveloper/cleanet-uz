import type { DataSource } from 'typeorm';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import type { AttendanceService } from '../../attendance/attendance.service';
import { enumerateDays } from '../analytics/business-stats-rules';

export type AttendanceFacts = {
  enabled: boolean;
  people: {
    name: string;
    lateCount: number;
    lateMinutes: number;
    absentDays: number;
  }[];
};

/** `timesheet` bir martada shundan uzun davrni bermaydi. */
const CHUNK_DAYS = 31;

/**
 * Kechikish va kelmagan kunlar. Belgilamay ishlagan odam «kelmagan» emas: shu
 * kuni buyurtma jurnalida amali bo'lsa, kun sanalmaydi. Muammo topuvchi
 * tekshiruv ham, «Tahlil» dagi «Xodimlar» ham shundan.
 */
export async function attendanceFacts(
  db: DataSource,
  attendance: AttendanceService,
  companyId: string,
  from: string,
  to: string,
): Promise<AttendanceFacts> {
  const days = enumerateDays(from, to);
  const byUser = new Map<string, AttendanceFacts['people'][number]>();
  const absent: { uid: string; day: string }[] = [];
  for (let i = 0; i < days.length; i += CHUNK_DAYS) {
    const part = days.slice(i, i + CHUNK_DAYS);
    const sheet = await attendance.timesheet(
      companyId,
      part[0],
      part[part.length - 1],
    );
    if (!sheet.enabled) return { enabled: false, people: [] };
    for (const r of sheet.rows) {
      const known = byUser.get(r.userId) ?? {
        name: r.fullName,
        lateCount: 0,
        lateMinutes: 0,
        absentDays: 0,
      };
      known.lateCount += r.totals.lateCount;
      known.lateMinutes += r.totals.lateMinutes;
      byUser.set(r.userId, known);
      for (const d of r.days) {
        if (d.state === 'absent') {
          absent.push({ uid: r.userId, day: d.workDate });
        }
      }
    }
  }
  if (absent.length) {
    const worked: { uid: string; day: string }[] = await db.query(
      `SELECT DISTINCT performed_by_id AS uid,
              to_char(created_at + interval '5 hours', 'YYYY-MM-DD') AS day
         FROM order_activity_logs
        WHERE company_id = $1 AND performed_by_id IS NOT NULL
          AND created_at >= $2 AND created_at <= $3`,
      [companyId, businessDayEdge(from, 'start'), businessDayEdge(to, 'end')],
    );
    const seen = new Set(worked.map((w) => `${w.uid}:${w.day}`));
    for (const a of absent) {
      if (!seen.has(`${a.uid}:${a.day}`)) byUser.get(a.uid)!.absentDays += 1;
    }
  }
  return { enabled: true, people: [...byUser.values()] };
}
