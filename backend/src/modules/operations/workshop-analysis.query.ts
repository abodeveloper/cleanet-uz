import {
  attendanceOn,
  rulesOn,
  userScheduleOn,
} from '../../common/settings/attendance-history';
import { Between, In, type EntityManager } from 'typeorm';
import {
  addDays,
  isAttendanceTracked,
  resolveAttendanceRules,
  resolveDayState,
  resolveSchedule,
  workDateOf,
} from '../../common/settings/attendance-rules';
import { businessDayStartUtc } from '../../common/utils/business-time.util';
import { hasWork, workDoers } from '../../common/utils/item-works.util';
import { workKey } from '../../common/utils/service-addons.util';
import {
  readWorkshopHistory,
  type HistoryRow,
} from '../../common/utils/workshop-pace.query';
import { workMinutesBetween } from '../../common/utils/workshop-pace.util';
import {
  visibleWashLines,
  workshopSidesOf,
} from '../../common/utils/workshop-labor.util';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { workshopCatalog } from './workshop-overview.query';
import { loadWorkshopStaff } from './workshop-team';
import {
  ANALYSIS_DAYS,
  analyzeLine,
  canTakeJob,
  type AnalysisJob,
  type AnalysisStaff,
  type LineAnalysis,
} from './workshop-analysis';

export type WorkshopAnalysis = {
  id: string;
  /** Bo'limi yo'q korxona yoki bo'limsiz buyumlar — `null`. */
  name: string | null;
  analysis: LineAnalysis;
};

/**
 * Hamma bo'lim tahlili. Bugun kirmaydi: kun ichida son o'zgarmaydi — karta
 * ertalab boshqa, tushda boshqa gap aytmaydi va AI matni kuniga bir marta
 * yoziladi.
 */
export async function loadWorkshopAnalysis(
  manager: EntityManager,
  companyId: string,
  now = new Date(),
): Promise<WorkshopAnalysis[]> {
  const [company, staff, catalog, { clock, rows }] = await Promise.all([
    manager.findOneOrFail(Company, {
      where: { id: companyId },
      select: [
        'id',
        'washLines',
        'defaultWorkPolicy',
        'attendanceEnabled',
        'attendanceEnabledAt',
        'attendanceRules',
        'attendanceHistory',
      ],
    }),
    loadWorkshopStaff(manager, companyId),
    workshopCatalog(manager, companyId),
    readWorkshopHistory(manager, companyId, ANALYSIS_DAYS + 1),
  ]);
  const today = workDateOf(now);
  const until = businessDayStartUtc(now);
  const history = rows.filter((r) => r.completedAt < until);
  const lines = company.washLines ?? [];
  const lineIds = lines.map((l) => l.id);
  const lineOf = (id: string | null) =>
    id && lineIds.includes(id) ? id : null;
  const wasAway = await loadAwayDays(manager, company, history, today, now);

  // Jamoada ishlangan vaqt har xodimniki — bu yerda takror emas.
  const load = new Map<string, number>();
  for (const r of history) {
    load.set(
      r.workerId,
      (load.get(r.workerId) ?? 0) +
        workMinutesBetween(clock, r.startedAt, r.completedAt),
    );
  }

  const stray = history.some((r) => !lineOf(r.washLineId));
  const groups: { id: string; lineId: string | null; name: string | null }[] =
    lines.length
      ? [
          ...lines.map((l) => ({ id: l.id, lineId: l.id, name: l.name })),
          ...(stray ? [{ id: 'none', lineId: null, name: null }] : []),
        ]
      : [{ id: 'all', lineId: null, name: null }];

  return groups.map(({ id, lineId, name }) => {
    const covers = (w: (typeof staff)[number], side: 'wash' | 'pack') => {
      if (!workshopSidesOf(w).includes(side)) return false;
      const seen = visibleWashLines(w, side, staff, lineIds);
      return !seen || !lineId || seen.includes(lineId);
    };
    const policy =
      lines.find((l) => l.id === lineId)?.multiJobPolicy ??
      company.defaultWorkPolicy;
    const lineWorks = catalog
      .filter((c) => lineOf(c.service.washLineId) === lineId)
      .flatMap((c) =>
        (c.service.addons ?? []).map((a) => ({
          kind: c.kindKey,
          name: a.name,
        })),
      );
    const people: AnalysisStaff = {
      nameOf: (workerId) =>
        staff.find((w) => w.id === workerId)?.fullName ?? null,
      wasAway,
      allowed: (kind, job) =>
        (job.type === 'work'
          ? workDoers(
              staff,
              { name: job.workName ?? '', leg: legOf(catalog, kind, job) },
              { categoryKey: kind, washLineId: lineId },
              lineIds,
            )
          : staff.filter((w) => covers(w, job.type as 'wash' | 'pack'))
        ).map((w) => w.id),
      candidates: (kind, job) =>
        staff
          .filter((w) => {
            const sides = (['wash', 'pack'] as const).filter((s) =>
              covers(w, s),
            );
            return canTakeJob(
              {
                sides,
                works: lineWorks.some((x) => hasWork(w, x.kind, x.name)),
                hasJob:
                  job.type === 'work'
                    ? hasWork(w, kind, job.workName ?? '')
                    : sides.includes(job.type),
              },
              job.type,
              policy === 'separate',
            );
          })
          .map((w) => w.id),
    };
    return {
      id,
      name,
      analysis: analyzeLine(
        history.filter((r) => lineOf(r.washLineId) === lineId),
        clock,
        people,
        today,
        load,
      ),
    };
  });
}

/** Ish yuvishdan oldinmi yoki keyin — katalogdan; o'chirilgan ish — keyin. */
function legOf(
  catalog: Awaited<ReturnType<typeof workshopCatalog>>,
  kind: string,
  job: AnalysisJob,
): string {
  const key = workKey(job.workName ?? '');
  return (
    catalog
      .filter((c) => c.kindKey === kind)
      .flatMap((c) => c.service.addons ?? [])
      .find((a) => workKey(a.name) === key)?.leg ?? 'after_wash'
  );
}

/**
 * Kim qaysi kuni ishda bo'lmagan: kelmagan, ruxsat olgan yoki dam olgan.
 * Davomat yoqilmagan yoki xodim unga kirmagan kunlar — `null`: tizim bilmagan
 * narsasidan xulosa chiqarmaydi. Belgilamay ishlagan odam «yo'q» emas.
 */
async function loadAwayDays(
  manager: EntityManager,
  company: Company,
  history: HistoryRow[],
  today: string,
  now: Date,
): Promise<AnalysisStaff['wasAway']> {
  const ids = [...new Set(history.map((r) => r.workerId))];
  if (!company.attendanceEnabled || !ids.length) return () => null;
  const [users, records] = await Promise.all([
    manager.find(User, {
      where: { companyId: company.id, id: In(ids) },
      select: [
        'id',
        'role',
        'attendanceSchedule',
        'attendanceScheduleHistory',
        'createdAt',
      ],
    }),
    manager.find(AttendanceRecord, {
      where: {
        companyId: company.id,
        userId: In(ids),
        workDate: Between(addDays(today, -ANALYSIS_DAYS - 7), today),
      },
    }),
  ]);
  const rules = resolveAttendanceRules(company.attendanceRules);
  const userOf = new Map(users.map((u) => [u.id, u]));
  const recordOf = new Map(
    records.map((r) => [`${r.userId}|${r.workDate}`, r]),
  );
  const worked = new Set(
    history.flatMap((r) => [
      `${r.workerId}|${workDateOf(r.startedAt)}`,
      `${r.workerId}|${workDateOf(r.completedAt)}`,
    ]),
  );
  const enabledFrom = company.attendanceEnabledAt
    ? workDateOf(company.attendanceEnabledAt)
    : null;
  return (workerId, date) => {
    const user = userOf.get(workerId);
    if (!user || !isAttendanceTracked(user.role, user.attendanceSchedule)) {
      return null;
    }
    const key = `${workerId}|${date}`;
    if (worked.has(key)) return false;
    const hired = workDateOf(user.createdAt);
    const { state } = resolveDayState({
      workDate: date,
      now,
      // O'sha kunning jadvali — «Davomat» sahifasi bilan bir xil javob.
      schedule: resolveSchedule(
        rulesOn(company.attendanceHistory, rules, date),
        userScheduleOn(
          user.attendanceScheduleHistory,
          user.attendanceSchedule,
          date,
        ),
      ),
      trackedFrom: hired,
      off: !attendanceOn(company.attendanceHistory, enabledFrom, date),
      record: recordOf.get(key) ?? null,
    });
    if (state === 'none' || state === 'not_yet') return null;
    return state === 'absent' || state === 'excused' || state === 'day_off';
  };
}
