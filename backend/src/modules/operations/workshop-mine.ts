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
import { workshopStartsOf } from '../../common/utils/workshop-starts.query';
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
  hasWork: boolean;
  signals: LineSignal[];
};

const WAITING_STEPS = ['wash_queue', 'drying', 'pack_queue'] as const;

type Job = 'wash' | 'pack' | 'work';
type Doing = {
  job: Job;
  workName: string | null;
  kindName: string;
  shortId: string;
  lineName: string | null;
  /** Qo'lida jami nechta buyum. */
  count: number;
};

/** Bo'lim kaliti: id'si, `none` — bo'limsiz, `all` — bo'lim ochilmagan. */
export const lineKeyOf = (
  service: Parameters<typeof washLineOf>[0],
  lines: { id: string; name: string }[],
): string => (lines.length ? (washLineOf(service, lines)?.id ?? 'none') : 'all');

/** Shu bo'limda kimga qaysi bosqichlar berilgan. */
export function workerStepsIn(
  data: Pick<WorkshopMineData, 'lines' | 'allStaff' | 'team' | 'catalog'>,
  worker: WorkshopStaff,
  lineKey: string,
): ItemStep[] {
  const { lines, allStaff, team } = data;
  const lineIds = lines.map((l) => l.id);
  const lineId = lineIds.includes(lineKey) ? lineKey : null;
  const works = data.catalog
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
 * Xodimning bosh sahifasi: O'ZI ishlaydigan bo'limlarning ko'rsatkichlari,
 * ulardagi buyurtmalar va kim nima qilyapti (egasi, 2026-12-22: «bo'lim
 * ko'rsatkichlari ularga ko'rsatilmayabdi»). Sonlar rahbar doskasidagi bilan
 * bitta hisobdan (`workshopView`).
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
  const lineIds = lines.map((l) => l.id);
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
  const lineRows = own.map(({ id, name, mine }) => {
    const board = boardOf(id);
    const inLine = live.filter((e) => keyOf(e.item.service) === id);
    return {
      id,
      name,
      /** Qaysi bosqichlar shu xodimniki. */
      mine,
      steps: board.steps,
      oldest: waits(board.oldest),
      late: waits(board.late),
      drying: board.drying,
      doneToday: board.doneToday,
      hasWork: board.hasWork,
      /** Shu bo'limdagi qo'shimcha ishlar va sahifasi («Dazmol»). */
      works: [
        ...new Map(
          [
            ...data.catalog
              .filter((s) => keyOf(s.service) === id)
              .flatMap((s) => s.service.addons ?? [])
              .filter((a) => isWorkshopLeg(a.leg)),
            ...inLine.flatMap((e) => e.work ?? []),
          ].map((w) => [workKey(w.name), w.name] as const),
        ),
      ].map(([key, workName]) => ({ name: workName, stepKey: `work:${key}` })),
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

  const doing = new Map<string, Doing>();
  const add = (workerId: string, entry: LiveItem, job: Job, name?: string) => {
    const seen = doing.get(workerId);
    if (seen) {
      seen.count += 1;
      return;
    }
    doing.set(workerId, {
      job,
      workName: name ?? null,
      kindName: entry.kindName,
      shortId: entry.item.shortId,
      lineName: washLineOf(entry.item.service, lines)?.name ?? null,
      count: 1,
    });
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
    .filter(
      (w) =>
        w.id !== userId &&
        !team.isAway(w) &&
        own.some((l) => stepsOf(w, l.id).length > 0),
    )
    .map((w) => ({
      id: w.id,
      name: w.fullName,
      avatarUrl: w.avatarUrl,
      /** `null` — hozir bo'sh. */
      doing: doing.get(w.id) ?? null,
    }))
    .sort((a, b) => Number(!a.doing) - Number(!b.doing));

  return { lines: lineRows, orders: orderRows, team: mates };
}
