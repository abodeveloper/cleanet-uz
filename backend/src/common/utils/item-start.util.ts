import { businessDayEndUtc } from './business-time.util';
import {
  deadlineUrgencyOf,
  effectiveDeadline,
  type DeadlineOrderInput,
} from './deadline-urgency.util';
import type { ItemPathStep } from './item-path.util';
import { queueRank, type QueueRankInput } from './order-queue-rank.util';
import {
  paceWork,
  subtractWorkMinutes,
  type PaceJob,
  type WorkshopPace,
} from './workshop-pace.util';

/**
 * «NIMANI BIRINCHI QILISH KERAK?» — tsexdagi yagona javob (egasi, 2026-12-22).
 *
 * Tayyor bo'lish muddatidan orqaga: qolgan ishlar va quritish vaqti ayriladi —
 * shu ishni ENG KECH qachon boshlash mumkinligi chiqadi. Muddati bir xil gilam va
 * ko'rpaning ko'rpasi birinchi: u uzoqroq quriydi. Navbat, xodimning bosh
 * sahifasi va eslatma shu yerdan o'qiydi.
 *
 * Rad etilgan: eng eskisi birinchi (muddatni ko'rmasdi), faqat eng yaqin muddat
 * (quritishni bilmasdi), dastur ishni o'zi taqsimlashi (bir kishi kelmasa buzilardi).
 */
export const START_GROUPS = ['urgent', 'overdue', 'today', 'later'] as const;
export type StartGroup = (typeof START_GROUPS)[number];

export type ItemStart = {
  group: StartGroup;
  /** Buyurtmaning amaldagi muddati (`effectiveDeadline`). */
  deadline: Date | null;
  /** Eng kech boshlash payti — tartib uchun; ekranda faqat `exact` bo'lsa. */
  startBy: Date | null;
  /**
   * Soatni ko'rsatsa bo'ladi: ish vaqti saqlangan va qolgan hamma ishning me'yori
   * bor. Aks holda faqat «bugun» deyiladi — taxminiy soat aldaydi.
   */
  exact: boolean;
  /** Oldinda turgan quritish (daqiqa): «6 soat quriydi, shuning uchun…». */
  dryingMinutes: number | null;
};

/**
 * Ish vaqti kiritilmagan korxona: ertalab shu soatdan oldin boshlanishi kerak
 * bo'lgan ish amalda BUGUN boshlanadi — tunda hech kim yuvmaydi.
 */
const MORNING_MINUTES = 9 * 60;

export function itemStartOf(input: {
  order: DeadlineOrderInput & QueueRankInput;
  /** `itemPathOf` — hozirgi bosqichdan oxirigacha. */
  path: ItemPathStep[];
  kind: string;
  pace: WorkshopPace;
  dryingMinutes: number | null | undefined;
  now?: Date;
}): ItemStart {
  const { path, kind, pace, now = new Date() } = input;
  const deadline = effectiveDeadline(input.order);
  const left = path.filter((s) => s.state !== 'done');
  const drying = left.some((s) => s.kind === 'dry' && s.state === 'next')
    ? input.dryingMinutes || null
    : null;
  let known = true;
  let startBy = deadline;
  if (startBy) {
    for (const step of [...left].reverse()) {
      if (step.kind === 'dry') {
        // Quritish tunda ham yuradi. Hozir quriyotgani — ishlashdan oldin turadi.
        if (step.state === 'next') {
          startBy = new Date(startBy.getTime() - (drying ?? 0) * 60_000);
        }
        continue;
      }
      const job: PaceJob =
        step.kind === 'work' ? paceWork(step.name ?? '') : step.kind;
      const usual = pace.usual(kind, job, 'active');
      if (usual === null) known = false;
      startBy = subtractWorkMinutes(pace.clock, startBy, usual ?? 0);
    }
  }
  return {
    group: groupOf(input.order, deadline, startBy, pace, now),
    deadline,
    startBy,
    exact: known && pace.clock.hours !== null && startBy !== null,
    dryingMinutes: drying,
  };
}

function groupOf(
  order: QueueRankInput,
  deadline: Date | null,
  startBy: Date | null,
  pace: WorkshopPace,
  now: Date,
): StartGroup {
  if (order.isUrgent) return 'urgent';
  const urgency = deadlineUrgencyOf(deadline, now);
  if (urgency === 'overdue') return 'overdue';
  if (!startBy) return 'later';
  if (urgency === 'today') return 'today';
  const morning = pace.clock.hours ? 0 : MORNING_MINUTES * 60_000;
  return startBy.getTime() <= businessDayEndUtc(now).getTime() + morning
    ? 'today'
    : 'later';
}

export type StartSortable = {
  start: ItemStart;
  order: QueueRankInput & { id: string; createdAt?: Date | string | null };
  isRewash?: boolean | null;
  shortId?: string | null;
};

const at = (value: Date | string | null | undefined): number =>
  value ? new Date(value).getTime() : Infinity;

/**
 * Guruh → boshlash vaqti → tezkor → qayta yuviladigan → eng eski. Buyurtmaning
 * bir guruhdagi buyumlari YONMA-YON turadi: o'rni eng shoshilgan buyumidan.
 */
export function sortByStart<T>(
  rows: T[],
  view: (row: T) => StartSortable,
): T[] {
  const list = rows.map((row) => ({ row, v: view(row) }));
  const key = (v: StartSortable) => `${v.start.group}|${v.order.id}`;
  const lead = new Map<string, { startBy: number; rewash: boolean }>();
  for (const { v } of list) {
    const known = lead.get(key(v));
    lead.set(key(v), {
      startBy: Math.min(known?.startBy ?? Infinity, at(v.start.startBy)),
      rewash: Boolean(known?.rewash || v.isRewash),
    });
  }
  const cmp = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
  list.sort(({ v: a }, { v: b }) => {
    const la = lead.get(key(a))!;
    const lb = lead.get(key(b))!;
    return (
      START_GROUPS.indexOf(a.start.group) -
        START_GROUPS.indexOf(b.start.group) ||
      cmp(la.startBy, lb.startBy) ||
      queueRank(a.order) - queueRank(b.order) ||
      Number(lb.rewash) - Number(la.rewash) ||
      cmp(at(a.order.createdAt), at(b.order.createdAt)) ||
      a.order.id.localeCompare(b.order.id) ||
      cmp(at(a.start.startBy), at(b.start.startBy)) ||
      (a.shortId ?? '').localeCompare(b.shortId ?? '', undefined, {
        numeric: true,
      })
    );
  });
  return list.map(({ row }) => row);
}

export type StartCounts = Record<StartGroup, number>;

export function countStarts(starts: ItemStart[]): StartCounts {
  const counts: StartCounts = { urgent: 0, overdue: 0, today: 0, later: 0 };
  for (const s of starts) counts[s.group] += 1;
  return counts;
}

const HALF_HOUR = 30 * 60_000;

/** Ekranga: soat faqat ishonchli bo'lsa, yarim soatga PASTGA yaxlitlab. */
export function startView(start: ItemStart, now = new Date()) {
  const by =
    start.exact && start.startBy
      ? new Date(Math.floor(start.startBy.getTime() / HALF_HOUR) * HALF_HOUR)
      : null;
  // O'tib ketgan soat ko'rsatilmaydi: «11:00 gacha boshlang» 17:30 da yolg'on.
  const passed = by !== null && by <= now;
  return {
    group: start.group,
    deadlineAt: start.deadline?.toISOString() ?? null,
    startBy: by && !passed ? by.toISOString() : null,
    passed,
    // Shoshilinch buyumning ham muddati o'tgan bo'lishi mumkin.
    late: start.deadline !== null && start.deadline < now,
    dryingMinutes: start.dryingMinutes,
  };
}
export type StartView = ReturnType<typeof startView>;
