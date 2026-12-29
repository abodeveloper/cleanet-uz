import { In, type EntityManager } from 'typeorm';
import {
  addDays,
  isAttendanceTracked,
  isOpenCheckIn,
  resolveAttendanceRules,
  resolveDayState,
  resolveSchedule,
  workDateOf,
} from '../../common/settings/attendance-rules';
import { UserRole } from '../../common/enums';
import { hasWork, workDoers } from '../../common/utils/item-works.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import {
  visibleWashLines,
  workshopSidesOf,
} from '../../common/utils/workshop-labor.util';
import { paceWork, type PaceJob } from '../../common/utils/workshop-pace.util';
import { washLineOf } from '../../common/utils/workshop-worker';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { User } from '../../entities/user.entity';
import type { JobStaff } from './workshop-signals';
import { loadLeaves } from '../attendance/leave-days.query';

export type WorkshopStaff = Pick<
  User,
  | 'id'
  | 'fullName'
  | 'phone'
  | 'avatarUrl'
  | 'role'
  | 'workshopJobs'
  | 'workshopWorks'
  | 'attendanceSchedule'
>;

/** Buyum kimning qo'lida; jamoa yozilmagan eski buyumda — yakka xodimi. */
export function holdersOf(item: OrderItem, side: 'wash' | 'pack') {
  const team = ((side === 'wash' ? item.washers : item.packagers) ?? []).filter(
    (w) => w.approved !== false,
  );
  const single = side === 'wash' ? item.workerId : item.packagerId;
  return team.length
    ? team.map((w) => ({
        workerId: w.workerId,
        isLead: Boolean(w.isLead),
        share: w.share ?? null,
      }))
    : single
      ? [{ workerId: single, isLead: true, share: null }]
      : [];
}

export const loadWorkshopStaff = (
  manager: EntityManager,
  companyId: string,
): Promise<WorkshopStaff[]> =>
  manager.find(User, {
    where: {
      companyId,
      role: In([UserRole.WASHER, UserRole.PACKAGER]),
      isActive: true,
    },
    order: { fullName: 'ASC' },
    select: [
      'id',
      'fullName',
      'phone',
      'avatarUrl',
      'role',
      'workshopJobs',
      'workshopWorks',
      'attendanceSchedule',
    ],
  });

/**
 * Hozir ishda BO'LMAGANLAR: kelmagan, dam olish kuni yoki ishdan ketgan. Davomat
 * yuritilmasa bo'sh — tizim bilmagan narsasini aytmaydi. Ish boshlanishidan oldin
 * hech kim «yo'q» emas (`not_yet`).
 */
export async function loadAway(
  manager: EntityManager,
  companyId: string,
  staff: Pick<WorkshopStaff, 'id' | 'role' | 'attendanceSchedule'>[],
  now: Date,
): Promise<Set<string>> {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'attendanceEnabled', 'attendanceRules'],
  });
  if (!company?.attendanceEnabled || !staff.length) return new Set();
  const rules = resolveAttendanceRules(company.attendanceRules);
  const today = workDateOf(now);
  const records = await manager.find(AttendanceRecord, {
    where: {
      companyId,
      userId: In(staff.map((w) => w.id)),
      workDate: In([addDays(today, -1), today]),
    },
  });
  const leaves = await loadLeaves(
    manager,
    companyId,
    today,
    today,
    staff.map((w) => w.id),
  );
  return new Set(
    staff
      .filter((w) => {
        if (!isAttendanceTracked(w.role, w.attendanceSchedule)) return false;
        const own = records.filter((r) => r.userId === w.id);
        // Tungi smena: kecha kelgan va hali ketmagan odam ishda.
        const night = own.some(
          (r) =>
            r.workDate !== today &&
            r.checkInAt &&
            !r.checkOutAt &&
            r.reviewStatus !== 'rejected' &&
            isOpenCheckIn(r, now),
        );
        if (night) return false;
        const { state } = resolveDayState({
          workDate: today,
          now,
          schedule: resolveSchedule(rules, w.attendanceSchedule),
          trackedFrom: null,
          // Ta'tildagi odam ertalab «hali kelmagan» emas — bugun yo'q.
          onLeave: leaves.some((l) => l.userId === w.id),
          record: own.find((r) => r.workDate === today) ?? null,
        });
        return state !== 'present' && state !== 'not_yet';
      })
      .map((w) => w.id),
  );
}

export type WorkshopPeople = {
  free: string[];
  away: { name: string; jobs: ('wash' | 'pack')[]; works: string[] }[];
};

/** Kim nima bilan band, kim bo'sh, kim yo'q — signallar va doska uchun bitta javob. */
export async function loadWorkshopTeam(
  manager: EntityManager,
  companyId: string,
  staff: WorkshopStaff[],
  live: LiveItem[],
  lines: { id: string; name: string }[],
  now: Date,
) {
  const lineIds = lines.map((l) => l.id);
  const doing = new Map<string, { doing: PaceJob; workName: string | null }>();
  for (const { item, step, works } of live) {
    const side =
      step === 'washing' ? 'wash' : step === 'packaging' ? 'pack' : null;
    if (side) {
      for (const h of holdersOf(item, side)) {
        doing.set(h.workerId, { doing: side, workName: null });
      }
    }
    for (const w of works) {
      if (w.workerId && !w.doneAt) {
        doing.set(w.workerId, { doing: paceWork(w.name), workName: w.name });
      }
    }
  }
  const away = await loadAway(manager, companyId, staff, now);
  // Davomatni belgilamagan, lekin ishlayotgan odam «kelmagan» emas.
  const isAway = (w: WorkshopStaff) => away.has(w.id) && !doing.has(w.id);

  const covers = (
    w: WorkshopStaff,
    side: 'wash' | 'pack',
    lineId: string | null,
  ) => {
    if (!workshopSidesOf(w).includes(side)) return false;
    const seen = visibleWashLines(w, side, staff, lineIds);
    return !seen || !lineId || seen.includes(lineId);
  };

  return {
    covers,
    isAway,
    staffOf(job: PaceJob, entry: LiveItem): JobStaff {
      const lineId = washLineOf(entry.item.service, lines)?.id ?? null;
      const doers =
        job === 'dry'
          ? []
          : job === 'wash' || job === 'pack'
            ? staff.filter((w) => covers(w, job, lineId))
            : entry.work
              ? workDoers(
                  staff,
                  entry.work,
                  { categoryKey: entry.kindKey, washLineId: lineId },
                  lineIds,
                )
              : [];
      const present = doers.filter((w) => !isAway(w));
      return {
        absent: doers.filter(isAway).map((w) => w.fullName),
        busy: present.flatMap((w) => {
          const at = doing.get(w.id);
          return at ? [{ name: w.fullName, ...at }] : [];
        }),
        free: present.filter((w) => !doing.has(w.id)).map((w) => w.fullName),
      };
    },
    /** Shu bo'limda ishlaydiganlar; faqat dazmollaydigan odam ham shu yerda. */
    peopleOf(lineId: string | null, entries: LiveItem[]): WorkshopPeople {
      const rows = staff.flatMap((w) => {
        const jobs = (['wash', 'pack'] as const).filter((side) =>
          covers(w, side, lineId),
        );
        const works = [
          ...new Set(
            entries.flatMap((e) =>
              e.required
                .filter((r) => hasWork(w, e.kindKey, r.name))
                .map((r) => r.name),
            ),
          ),
        ];
        return jobs.length || works.length ? [{ w, jobs, works }] : [];
      });
      return {
        free: rows
          .filter(({ w }) => !doing.has(w.id) && !isAway(w))
          .map(({ w }) => w.fullName),
        away: rows
          .filter(({ w }) => isAway(w))
          .map(({ w, jobs, works }) => ({ name: w.fullName, jobs, works })),
      };
    },
  };
}
