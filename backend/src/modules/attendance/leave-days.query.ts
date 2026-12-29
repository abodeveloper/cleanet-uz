import type { EntityManager } from 'typeorm';
import {
  rulesOn,
  userScheduleOn,
  type AttendanceHistory,
  type AttendanceUserHistory,
} from '../../common/settings/attendance-history';
import {
  daysOf,
  type AttendanceLeaveKind,
} from '../../common/settings/attendance-leave';
import {
  isWorkDay,
  resolveAttendanceRules,
  resolveSchedule,
  type AttendanceUserSchedule,
} from '../../common/settings/attendance-rules';

export interface LeaveRow {
  id: string;
  userId: string;
  kind: AttendanceLeaveKind;
  fromDate: string;
  toDate: string;
  paid: boolean | null;
}

/** Oraliqqa tegadigan, bekor qilinmagan ta'tillar. */
export function loadLeaves(
  m: EntityManager,
  companyId: string,
  from: string,
  to: string,
  userIds?: string[],
): Promise<LeaveRow[]> {
  return m.query(
    `SELECT id, user_id AS "userId", kind, paid,
            from_date::text AS "fromDate", to_date::text AS "toDate"
       FROM attendance_leaves
      WHERE company_id = $1 AND cancelled_at IS NULL
        AND from_date <= $3::date AND to_date >= $2::date
        AND ($4::uuid[] IS NULL OR user_id = ANY($4::uuid[]))
      ORDER BY from_date`,
    [companyId, from, to, userIds ?? null],
  );
}

/** Davomatda kelgani tasdiqlangan kunlar — `xodim:kun`. */
async function cameDays(
  m: EntityManager,
  companyId: string,
  userIds: string[],
  from: string,
  to: string,
): Promise<Set<string>> {
  const rows: { key: string }[] = await m.query(
    `SELECT user_id || ':' || work_date::text AS key
       FROM attendance_records
      WHERE company_id = $1 AND user_id = ANY($2::uuid[])
        AND work_date BETWEEN $3::date AND $4::date
        AND check_in_at IS NOT NULL
        AND review_status IN ('none', 'approved')`,
    [companyId, userIds, from, to],
  );
  return new Set(rows.map((r) => r.key));
}

/**
 * Ish haqiga tegadigan ta'til kunlari. `unpaid` — haq to'lanmaydigan har
 * kalendar kun; `paid` — haq to'lanadigan ISH kunlari (o'sha kunning
 * jadvali bilan). Kelgan kun ikkalasiga ham kirmaydi: u oddiy ish kuni.
 */
export async function loadLeavePayDays(
  m: EntityManager,
  companyId: string,
  from: string,
  to: string,
  userIds?: string[],
): Promise<{
  unpaid: Map<string, Set<string>>;
  paid: Map<string, Set<string>>;
}> {
  const out = {
    unpaid: new Map<string, Set<string>>(),
    paid: new Map<string, Set<string>>(),
  };
  if (from > to) return out;
  const leaves = (await loadLeaves(m, companyId, from, to, userIds)).filter(
    (l) => l.paid !== null,
  );
  if (!leaves.length) return out;
  const ids = [...new Set(leaves.map((l) => l.userId))];
  const [came, [company], users] = await Promise.all([
    cameDays(m, companyId, ids, from, to),
    m.query<{ rules: unknown; history: AttendanceHistory | null }[]>(
      `SELECT attendance_rules AS rules, attendance_history AS history
         FROM companies WHERE id = $1`,
      [companyId],
    ),
    m.query<
      {
        id: string;
        schedule: AttendanceUserSchedule | null;
        history: AttendanceUserHistory | null;
      }[]
    >(
      `SELECT id, attendance_schedule AS schedule,
              attendance_schedule_history AS history
         FROM users WHERE id = ANY($1::uuid[])`,
      [ids],
    ),
  ]);
  const rules = resolveAttendanceRules(company?.rules);
  const userOf = new Map(users.map((u) => [u.id, u]));
  for (const l of leaves) {
    const user = userOf.get(l.userId);
    const target = l.paid ? out.paid : out.unpaid;
    const set = target.get(l.userId) ?? new Set<string>();
    target.set(l.userId, set);
    for (const day of daysOf(
      l.fromDate > from ? l.fromDate : from,
      l.toDate < to ? l.toDate : to,
    )) {
      if (came.has(`${l.userId}:${day}`)) continue;
      const schedule = resolveSchedule(
        rulesOn(company?.history, rules, day),
        userScheduleOn(user?.history, user?.schedule, day),
      );
      if (!l.paid || isWorkDay(schedule, day)) set.add(day);
    }
  }
  return out;
}
