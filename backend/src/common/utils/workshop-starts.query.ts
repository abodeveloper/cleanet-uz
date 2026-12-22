import { In, type EntityManager } from 'typeorm';
import { User } from '../../entities/user.entity';
import { UserRole } from '../enums';
import { startOfItem } from './item-start.query';
import {
  countStarts,
  sortByStart,
  type ItemStart,
  type StartCounts,
} from './item-start.util';
import { workDoers } from './item-works.util';
import { workKey } from './service-addons.util';
import { loadWorkshopItems, type LiveItem } from './workshop-items.query';
import { visibleWashLines } from './workshop-labor.util';
import type { WorkshopPace } from './workshop-pace.util';
import { companyWashLines } from './workshop-worker';

/** Boshlanishini kutayotgan buyum va uning hozirgi ishi. */
export type WaitingItem = LiveItem & {
  start: ItemStart;
  job: 'wash' | 'pack' | 'work';
  /** Bo'lim sahifasidagi bosqich: `wash`, `pack`, `work:<ish kaliti>`. */
  stepKey: string;
  /** Sahifa manzilidagi bo'lim: id, `none` yoki (bo'lim yo'q bo'lsa) `all`. */
  lineId: string;
};

/** Xodim hozir ishlayotgan buyum («Qo'limda»). */
export type HandItem = LiveItem & {
  job: WaitingItem['job'];
  lineId: string;
  since: Date | null;
};

type Staff = Pick<
  User,
  'id' | 'role' | 'workshopJobs' | 'workshopWorks' | 'attendanceSchedule'
>;

export type WorkerStarts = {
  waiting: WaitingItem[];
  counts: StartCounts;
  /** Bugun boshlanishi kerak: hammasi, «Keyinroq bo'ladi» dan tashqari. */
  due: number;
  hand: HandItem[];
  lines: { id: string; name: string }[];
};

/**
 * Xodimning BUGUNGI ishi: bosh sahifadagi blok va eslatma shu bitta javobdan —
 * xabar «5 ta» deb, ekran «3 ta» ko'rsatmasin. Kim nimani ko'rishi navbat
 * sahifasi bilan bir xil (`applyWashLines`, `workDoers`).
 */
export async function loadWorkshopStarts(
  manager: EntityManager,
  companyId: string,
  now = new Date(),
) {
  const [{ items, pace }, lines, staff] = await Promise.all([
    loadWorkshopItems(manager, companyId, now.getTime()),
    companyWashLines(manager, companyId),
    manager.find(User, {
      where: {
        companyId,
        isActive: true,
        role: In([UserRole.WASHER, UserRole.PACKAGER]),
      },
      select: [
        'id',
        'role',
        'workshopJobs',
        'workshopWorks',
        'attendanceSchedule',
      ],
    }),
  ]);
  return workshopStartsOf({ items, pace, lines, staff, now });
}

/** Buyumlar allaqachon o'qilgan bo'lsa (bo'lim ko'rsatkichlari) — so'rovsiz. */
export function workshopStartsOf(data: {
  items: LiveItem[];
  pace: WorkshopPace;
  lines: { id: string; name: string }[];
  staff: Staff[];
  now: Date;
}): {
  staff: Staff[];
  pace: WorkshopPace;
  /** Hamma kutayotgan buyum — kim ko'rishidan qat'i nazar. */
  waiting: WaitingItem[];
  forWorker(userId: string): WorkerStarts;
} {
  const { items, pace, lines, staff, now } = data;
  const lineIds = lines.map((l) => l.id);
  const lineOf = (item: LiveItem['item']): string => {
    const id = item.service?.washLineId;
    if (!lineIds.length) return 'all';
    return id && lineIds.includes(id) ? id : 'none';
  };
  const waiting = items.flatMap((entry): WaitingItem[] => {
    const { item, step, work, works, required } = entry;
    const job =
      step === 'wash_queue'
        ? ('wash' as const)
        : step === 'pack_queue'
          ? ('pack' as const)
          : (step === 'before_work' || step === 'after_work') &&
              work &&
              !works.some((w) => w.addonId === work.id && !w.doneAt)
            ? ('work' as const)
            : null;
    if (!job) return [];
    return [
      {
        ...entry,
        job,
        stepKey: job === 'work' ? `work:${workKey(work!.name)}` : job,
        lineId: lineOf(item),
        start: startOfItem({
          item,
          order: item.order,
          service: item.service,
          required,
          works,
          pace,
          now,
        }),
      },
    ];
  });

  const sees = (worker: Staff, entry: WaitingItem): boolean => {
    const { item, job, work, kindKey } = entry;
    const washLineId = item.service?.washLineId;
    if (job === 'work') {
      return workDoers(
        staff,
        work!,
        { categoryKey: kindKey, washLineId },
        lineIds,
      ).includes(worker);
    }
    const team = job === 'wash' ? item.washers : item.packagers;
    if (team?.some((m) => m.workerId === worker.id)) return true;
    const seen = visibleWashLines(worker, job, staff, lineIds);
    // Bo'sh ro'yxat — bu ish unga berilmagan: bo'limsiz buyum ham emas.
    if (!seen) return true;
    return seen.length > 0 && (!washLineId || seen.includes(washLineId));
  };

  return {
    staff,
    pace,
    waiting,
    forWorker(userId) {
      const worker = staff.find((w) => w.id === userId);
      const own = sortByStart(
        worker ? waiting.filter((e) => sees(worker, e)) : [],
        ({ item, start }) => ({
          start,
          order: item.order,
          isRewash: item.isRewash,
          shortId: item.shortId,
        }),
      );
      const counts = countStarts(own.map((e) => e.start));
      return {
        waiting: own,
        counts,
        due: counts.urgent + counts.overdue + counts.today,
        hand: items
          .flatMap((entry) => inHand(entry, userId, lineOf(entry.item)))
          .sort((a, b) => +(a.since ?? 0) - +(b.since ?? 0)),
        lines: lines.filter((l) => own.some((e) => e.lineId === l.id)),
      };
    },
  };
}

function inHand(entry: LiveItem, userId: string, lineId: string): HandItem[] {
  const { item, step, works } = entry;
  const side =
    step === 'washing' ? 'wash' : step === 'packaging' ? 'pack' : null;
  if (side) {
    // Menyu va «Qo'limda» sahifasi bilan bitta shart (`IN_HAND_SQL`): jamoa yozuvi.
    const team = side === 'wash' ? item.washers : item.packagers;
    return team?.some((m) => m.workerId === userId && m.approved)
      ? [
          {
            ...entry,
            job: side,
            lineId,
            since:
              (side === 'wash'
                ? item.washingStartedAt
                : item.packagingStartedAt) ?? null,
          },
        ]
      : [];
  }
  const open = works.find((w) => w.workerId === userId && !w.doneAt);
  return open
    ? [{ ...entry, job: 'work', lineId, since: open.startedAt ?? null }]
    : [];
}
