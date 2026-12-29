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
 * hukm `timesheet` ning o'zida (`workedUnmarked`). Muammo topuvchi
 * tekshiruv ham, «Tahlil» dagi «Xodimlar» ham shundan.
 */
export async function attendanceFacts(
  attendance: AttendanceService,
  companyId: string,
  from: string,
  to: string,
): Promise<AttendanceFacts> {
  const days = enumerateDays(from, to);
  const byUser = new Map<string, AttendanceFacts['people'][number]>();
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
      known.absentDays += r.totals.absentDays;
      byUser.set(r.userId, known);
    }
  }
  return { enabled: true, people: [...byUser.values()] };
}
