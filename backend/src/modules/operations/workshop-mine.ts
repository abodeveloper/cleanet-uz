import type { EntityManager } from 'typeorm';
import {
  serviceBaseItemName,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
} from '../../common/utils/deadline-urgency.util';
import type { ItemStep } from '../../common/utils/item-step.util';
import { workDoers } from '../../common/utils/item-works.util';
import { isWorkshopLeg, workKey } from '../../common/utils/service-addons.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import type { WorkshopPace } from '../../common/utils/workshop-pace.util';
import {
  workshopStartsOf,
  type WaitingItem,
} from '../../common/utils/workshop-starts.query';
import { washLineOf } from '../../common/utils/workshop-worker';
import type { Order } from '../../entities/order.entity';
import { openItemsOf, type workshopCatalog } from './workshop-overview.query';
import { isReadyInWorkshop, type LineSignal } from './workshop-signals';
import {
  holdersOf,
  type loadWorkshopTeam,
  type WorkshopStaff,
} from './workshop-team';

export type WorkshopMineData = {
  companyId: string;
  now: Date;
  lines: { id: string; name: string }[];
  allStaff: WorkshopStaff[];
  items: LiveItem[];
  pace: WorkshopPace;
  team: Awaited<ReturnType<typeof loadWorkshopTeam>>;
  catalog: Awaited<ReturnType<typeof workshopCatalog>>;
};

/** Doska javobidan xodimga kerak bo'lgan qismi (`workshopView`). */
type LineBoard = {
  steps: Record<ItemStep, number>;
  oldest: Partial<Record<ItemStep, number>>;
  late: Partial<Record<ItemStep, number>>;
  drying: { soon: number; nextMinutes: number | null };
  doneToday: { wash: number; pack: number };
  signals: LineSignal[];
};

type Job = 'wash' | 'pack' | 'work';

/** «4 ta yuvish, 1 ta dazmol»: ish bo'yicha son, buyum yo'lidagi tartibda. */
function todoOf(waiting: WaitingItem[]) {
  const path: Partial<Record<ItemStep, number>> = {
    before_work: 0,
    wash_queue: 1,
    after_work: 2,
    pack_queue: 3,
  };
  const rows = new Map<
    string,
    { job: Job; stepKey: string; workName: string | null; count: number }
  >();
  const ordered = [...waiting].sort(
    (a, b) => (path[a.step!] ?? 0) - (path[b.step!] ?? 0),
  );
  for (const { job, stepKey, work } of ordered) {
    const row = rows.get(stepKey) ?? {
      job,
      stepKey,
      workName: job === 'work' ? (work?.name ?? null) : null,
      count: 0,
    };
    row.count += 1;
    rows.set(stepKey, row);
  }
  return [...rows.values()];
}

const WAITING_STEPS = ['wash_queue', 'drying', 'pack_queue'] as const;

type Doing = {
  lineId: string;
  job: Job;
  workName: string | null;
  kindName: string;
  shortId: string;
  lineName: string | null;
  /** Shu bo'limda qo'lida nechta buyum. */
  count: number;
};

/** Bo'lim kaliti: id'si, `none` — bo'limsiz, `all` — bo'lim ochilmagan. */
export const lineKeyOf = (
  service: Parameters<typeof washLineOf>[0],
  lines: { id: string; name: string }[],
): string =>
  lines.length ? (washLineOf(service, lines)?.id ?? 'none') : 'all';

type StaffData = Pick<
  WorkshopMineData,
  'lines' | 'allStaff' | 'team' | 'catalog'
>;

/** Shu bo'limda kimga qaysi qo'shimcha ishlar berilgan («Dazmol»). */
function workerWorksIn(
  { lines, allStaff, catalog }: StaffData,
  worker: WorkshopStaff,
  lineKey: string,
) {
  const lineIds = lines.map((l) => l.id);
  const lineId = lineIds.includes(lineKey) ? lineKey : null;
  return catalog
    .filter((s) => lineKeyOf(s.service, lines) === lineKey)
    .flatMap((s) =>
      (s.service.addons ?? []).filter(
        (a) =>
          isWorkshopLeg(a.leg) &&
          workDoers(
            allStaff,
            a,
            { categoryKey: s.kindKey, washLineId: lineId },
            lineIds,
          ).includes(worker),
      ),
    );
}

/** Shu bo'limda kimga qaysi bosqichlar berilgan. */
export function workerStepsIn(
  data: StaffData,
  worker: WorkshopStaff,
  lineKey: string,
): ItemStep[] {
  const { lines, team } = data;
  const lineId = lines.some((l) => l.id === lineKey) ? lineKey : null;
  const works = workerWorksIn(data, worker, lineKey);
  return [
    ...(works.some((w) => w.leg === 'before_wash')
      ? (['before_work'] as const)
      : []),
    ...(team.covers(worker, 'wash', lineId) ? (['wash_queue'] as const) : []),
    ...(works.some((w) => w.leg === 'after_wash')
      ? (['after_work'] as const)
      : []),
    ...(team.covers(worker, 'pack', lineId) ? (['pack_queue'] as const) : []),
  ];
}

/**
 * Xodimga: O'ZI ishlaydigan bo'limlarning ko'rsatkichlari, ulardagi buyurtmalar
 * va kim nima qilyapti (egasi, 2026-12-22: «bo'lim ko'rsatkichlari ularga
 * ko'rsatilmayabdi»). Bitta javobdan ikki sahifa o'qiydi: bosh sahifa — bo'limda
 * uni nima kutayotgani (`todo`), bo'limning «Asosiy»si — qolgani. Sonlar rahbar
 * doskasidagi bilan bitta hisobdan (`workshopView`).
 *
 * Maydonlar QO'LDA tanlanadi, doska javobi berib yuborilmaydi: narx, mijoz va
 * xodim telefoni, hamkasb bitta buyumni qancha vaqtdan beri qilayotgani va
 * kimning ruxsati olingani xodimga chiqmaydi.
 */
export async function myWorkshop(
  manager: EntityManager,
  userId: string,
  data: WorkshopMineData,
  boardOf: (lineId: string) => LineBoard,
) {
  const { lines, allStaff, items, team } = data;
  const keyOf = (service: Parameters<typeof washLineOf>[0]) =>
    lineKeyOf(service, lines);
  const me = allStaff.find((w) => w.id === userId);
  if (!me) return { lines: [], orders: [], team: [] };

  const { waiting, hand } = workshopStartsOf({
    ...data,
    staff: allStaff,
  }).forWorker(userId);
  const waitingIds = new Set(waiting.map((w) => w.item.id));
  const handIds = new Set(hand.map((h) => h.item.id));

  const stepsOf = (worker: WorkshopStaff, lineKey: string) =>
    workerStepsIn(data, worker, lineKey);

  const live = items.filter((e) => e.step);
  const busy = new Set(live.map((e) => keyOf(e.item.service)));
  const known = lines.length
    ? [
        ...lines,
        // «Bo'limsiz» — faqat unda buyum bo'lsa.
        ...(busy.has('none') ? [{ id: 'none', name: null }] : []),
      ]
    : [{ id: 'all', name: null }];
  // Boshqa bo'lim buyumida jamoada bo'lsa, o'sha bo'lim ham ko'rinadi.
  const own = known.flatMap(({ id, name }) => {
    const mine = stepsOf(me, id);
    const holds = hand.some((h) => h.lineId === id);
    return mine.length || holds ? [{ id, name, mine }] : [];
  });
  const ownIds = new Set(own.map((l) => l.id));

  // Yuvilayotgan va qadoqlanayotgan buyum hamkasbning qo'lida: uning qancha
  // turgani shu odamga baho bo'lib o'qilardi, shuning uchun u faqat rahbarda.
  const waits = (map: Partial<Record<ItemStep, number>>) =>
    Object.fromEntries(
      WAITING_STEPS.flatMap((s) => (map[s] === undefined ? [] : [[s, map[s]]])),
    ) as Partial<Record<ItemStep, number>>;
  // Har qo'shimcha ish alohida: «Dazmol» navbati «Tikish» niki bilan qo'shilib
  // ketmasin, kutayotgani va qilinayotgani ham bitta son bo'lmasin.
  const worksOf = (lineId: string) => {
    const services = data.catalog.filter((s) => keyOf(s.service) === lineId);
    const mine = new Set(
      workerWorksIn(data, me, lineId).map((w) => workKey(w.name)),
    );
    const rows = new Map<
      string,
      {
        name: string;
        stepKey: string;
        beforeWash: boolean;
        mine: boolean;
        kinds: string[];
        waiting: number;
        active: number;
      }
    >();
    const row = (work: { name: string; leg?: string | null }) => {
      const key = workKey(work.name);
      const seen = rows.get(key) ?? {
        name: work.name,
        stepKey: `work:${key}`,
        beforeWash: work.leg === 'before_wash',
        mine: mine.has(key),
        kinds: [],
        waiting: 0,
        active: 0,
      };
      rows.set(key, seen);
      return seen;
    };
    for (const { service } of services) {
      for (const addon of service.addons ?? []) {
        if (!isWorkshopLeg(addon.leg)) continue;
        const { kinds } = row(addon);
        const kind = serviceBaseItemName(service);
        if (!kinds.includes(kind)) kinds.push(kind);
      }
    }
    for (const entry of live) {
      if (!entry.work || keyOf(entry.item.service) !== lineId) continue;
      if (entry.step !== 'before_work' && entry.step !== 'after_work') continue;
      const begun = entry.works.some(
        (w) => w.addonId === entry.work!.id && !w.doneAt,
      );
      row(entry.work)[begun ? 'active' : 'waiting'] += 1;
    }
    return [...rows.values()];
  };
  const lineRows = own.map(({ id, name, mine }) => {
    const board = boardOf(id);
    return {
      id,
      name,
      /** Qaysi bosqichlar shu xodimniki. */
      mine,
      /** Shu bo'limda aynan shu xodimni kutayotgan ishlar. */
      todo: todoOf(waiting.filter((w) => w.lineId === id)),
      steps: board.steps,
      oldest: waits(board.oldest),
      late: waits(board.late),
      drying: board.drying,
      doneToday: board.doneToday,
      works: worksOf(id),
      /** Odatdagidan uzoq kutayotganlar; kim aybdorligi aytilmaydi. */
      waiting: board.signals.flatMap((s) =>
        s.type === 'waiting'
          ? [
              {
                job: s.job,
                workName: s.workName,
                kindName: s.kindName,
                count: s.count,
              },
            ]
          : [],
      ),
    };
  });

  const orders = new Map<string, Order>();
  for (const { item } of live) {
    if (ownIds.has(keyOf(item.service))) orders.set(item.orderId, item.order);
  }
  const entries = new Map(live.map((e) => [e.item.id, e]));
  const siblings = new Map<string, Awaited<ReturnType<typeof openItemsOf>>>();
  for (const item of await openItemsOf(manager, data.companyId, [
    ...orders.keys(),
  ])) {
    siblings.set(item.orderId, [...(siblings.get(item.orderId) ?? []), item]);
  }
  const orderRows = [...orders.values()]
    .map((order) => {
      const deadline = effectiveDeadline(order);
      const parts = siblings.get(order.id) ?? [];
      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customer?.fullName ?? null,
        orderType: order.orderType,
        isUrgent: Boolean(order.isUrgent),
        deadlineAt: deadline?.toISOString() ?? null,
        urgency: deadlineUrgencyOf(deadline, data.now),
        ready: parts.filter((i) => isReadyInWorkshop(i.itemStatus)).length,
        items: parts.map((item) => {
          const entry = entries.get(item.id);
          const begun = entry?.works.some((w) => !w.doneAt) ?? false;
          return {
            itemId: item.id,
            lineId: keyOf(item.service),
            lineName: washLineOf(item.service, lines)?.name ?? null,
            kindName: item.service ? serviceBaseItemName(item.service) : '—',
            itemKind: item.service ? serviceItemKind(item.service) : null,
            ready: isReadyInWorkshop(item.itemStatus),
            status: item.itemStatus,
            step: entry?.step ?? null,
            workName: entry?.work?.name ?? null,
            started: begun,
            /** `todo` — shu xodimni kutyapti, `hand` — uning qo'lida. */
            mine: handIds.has(item.id)
              ? ('hand' as const)
              : waitingIds.has(item.id)
                ? ('todo' as const)
                : null,
          };
        }),
      };
    })
    .sort(compareByQueueOrder);

  // Bo'lim bo'yicha alohida: hamkasb boshqa bo'limda ishlayotgan bo'lsa, bu
  // bo'limda «bo'sh» deb ko'rinmasin.
  const doing = new Map<string, Doing[]>();
  const add = (workerId: string, entry: LiveItem, job: Job, name?: string) => {
    const lineId = keyOf(entry.item.service);
    const list = doing.get(workerId) ?? [];
    const seen = list.find((d) => d.lineId === lineId);
    if (seen) {
      seen.count += 1;
      return;
    }
    list.push({
      lineId,
      job,
      workName: name ?? null,
      kindName: entry.kindName,
      shortId: entry.item.shortId,
      lineName: washLineOf(entry.item.service, lines)?.name ?? null,
      count: 1,
    });
    doing.set(workerId, list);
  };
  for (const entry of live) {
    const side =
      entry.step === 'washing'
        ? 'wash'
        : entry.step === 'packaging'
          ? 'pack'
          : null;
    if (side) {
      for (const h of holdersOf(entry.item, side)) {
        add(h.workerId, entry, side);
      }
    }
    for (const w of entry.works) {
      if (w.workerId && !w.doneAt) add(w.workerId, entry, 'work', w.name);
    }
  }
  const mates = allStaff
    .filter((w) => w.id !== userId && !team.isAway(w))
    .map((w) => {
      const busyIn = doing.get(w.id) ?? [];
      return {
        id: w.id,
        name: w.fullName,
        avatarUrl: w.avatarUrl,
        /** Shu xodimning qaysi bo'limlarida hamkasb: ishi bor yoki buyum ushlab turibdi. */
        lineIds: own.flatMap(({ id }) =>
          stepsOf(w, id).length || busyIn.some((d) => d.lineId === id)
            ? [id]
            : [],
        ),
        /**
         * Bo'lim bo'yicha; bo'sh ro'yxat — hozir bo'sh. Nomi `doing` EMAS: u bitta
         * obyekt edi, yangilanmagan ochiq sahifa ro'yxatni o'qib yiqilardi.
         */
        jobs: busyIn,
      };
    })
    .filter((w) => w.lineIds.length)
    .sort((a, b) => Number(!a.jobs.length) - Number(!b.jobs.length));

  return { lines: lineRows, orders: orderRows, team: mates };
}
