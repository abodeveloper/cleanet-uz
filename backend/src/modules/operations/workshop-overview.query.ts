import { In, IsNull, Not, type EntityManager } from 'typeorm';
import {
  OrderLifecycleStatus,
  TERMINAL_ITEM_STATUSES,
  WorkLogRole,
  WorkLogStatus,
} from '../../common/enums';
import {
  serviceBaseItemName,
  serviceGroupKey,
} from '../../common/settings/service-catalog';
import { businessDayStartUtc } from '../../common/utils/business-time.util';
import {
  compareByQueueOrder,
  deadlineUrgencyOf,
  effectiveDeadline,
} from '../../common/utils/deadline-urgency.util';
import { itemPathOf } from '../../common/utils/item-path.util';
import { startOfItem } from '../../common/utils/item-start.query';
import type { ItemStep } from '../../common/utils/item-step.util';
import { isWorkshopLeg } from '../../common/utils/service-addons.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import {
  paceWork,
  type PaceJob,
  type WorkshopPace,
} from '../../common/utils/workshop-pace.util';
import type { WaitingItem } from '../../common/utils/workshop-starts.query';
import { washLineOf } from '../../common/utils/workshop-worker';
import type { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Service } from '../../entities/service.entity';
import {
  compareOrderDay,
  orderDueOf,
  orderStateOf,
} from './workshop-order-state';
import {
  earliestReady,
  halfHourUp,
  isReadyInWorkshop,
  isSplittable,
  orderSignal,
} from './workshop-signals';

type LineService = Pick<Service, 'washLineId' | 'name' | 'itemName'>;

/** Katalog: qaysi turda quritish va qo'shimcha ish bor. */
export async function workshopCatalog(
  manager: EntityManager,
  companyId: string,
) {
  const services = await manager.find(Service, {
    where: { companyId, isActive: true, archivedAt: IsNull() },
    select: ['id', 'name', 'itemName', 'addons', 'washLineId', 'dryingMinutes'],
  });
  return services.map((service) => ({
    service,
    kindKey: serviceGroupKey(service),
    hasWork: (service.addons ?? []).some((a) => isWorkshopLeg(a.leg)),
    hasDrying: Boolean(service.dryingMinutes),
  }));
}

/** Bugun tugagan yuvish va qadoqlash: jamoa ishi va qayta yuvish — bitta buyum. */
export async function workshopDoneToday(
  manager: EntityManager,
  companyId: string,
  now: Date,
) {
  const rows: {
    role: WorkLogRole;
    n: number;
    name: string;
    item_name: string | null;
    item_kind: string | null;
    wash_line_id: string | null;
  }[] = await manager
    .createQueryBuilder(OrderItemWorkLog, 'log')
    .innerJoin('log.orderItem', 'item')
    .innerJoin('item.service', 'service')
    .select('log.role', 'role')
    .addSelect('COUNT(DISTINCT log.orderItemId)::int', 'n')
    .addSelect('service.name', 'name')
    .addSelect('service.itemName', 'item_name')
    .addSelect('service.itemKind', 'item_kind')
    .addSelect('service.washLineId', 'wash_line_id')
    .where('log.companyId = :companyId', { companyId })
    .andWhere('log.status = :counted', { counted: WorkLogStatus.COUNTED })
    .andWhere('log.role IN (:...roles)', {
      roles: [WorkLogRole.WASHER, WorkLogRole.PACKAGER],
    })
    .andWhere('log.completedAt >= :from', { from: businessDayStartUtc(now) })
    .groupBy('log.role')
    .addGroupBy('service.id')
    .getRawMany();
  return rows.map((r) => {
    const service: LineService = {
      name: r.name,
      itemName: r.item_name,
      washLineId: r.wash_line_id,
    };
    return {
      side:
        r.role === WorkLogRole.WASHER ? ('wash' as const) : ('pack' as const),
      count: r.n,
      service: service as Service,
      kindKey: serviceGroupKey(service),
      kindName: serviceBaseItemName(service),
      itemKind: r.item_kind,
    };
  });
}

/** Qatordagi bir bo'lak: shu buyumlar hozir qayerda. */
export type OrderPartState =
  | {
      type: 'step';
      step: ItemStep;
      workName: string | null;
      /** Qo'shimcha ish boshlanganmi: «dazmol kutyapti» emas, «dazmolda». */
      started: boolean;
      late: boolean;
      /** Quriyotganida — oxirgisi qachon quriydi; vaqti noma'lum bo'lsa `null`. */
      dryUntil: string | null;
    }
  | { type: 'ready'; place: string | null }
  | { type: 'status'; status: OrderLifecycleStatus };

/** Buyurtmalarning chiqib ketmagan hamma buyumi — tayyori va qabul kutayotgani ham. */
export const openItemsOf = async (
  manager: EntityManager,
  companyId: string,
  orderIds: string[],
) =>
  orderIds.length
    ? manager.find(OrderItem, {
        where: {
          companyId,
          orderId: In(orderIds),
          itemStatus: Not(In(TERMINAL_ITEM_STATUSES)),
        },
        relations: ['service'],
        order: { createdAt: 'ASC' },
      })
    : [];

/** Tsexdagi buyurtmalar: buyumlari hozir qayerda, ulguradimi, nima qilsa bo'ladi. */
export async function loadWorkshopOrders(
  manager: EntityManager,
  data: {
    companyId: string;
    now: Date;
    items: LiveItem[];
    lines: { id: string; name: string }[];
    pace: WorkshopPace;
    /** Boshlanishini kutayotganlar (`workshopStartsOf`). */
    waiting: WaitingItem[];
    staffOf: (job: PaceJob, entry: LiveItem) => { free: string[] };
  },
) {
  const { companyId, now, lines, pace } = data;
  const live = new Map(data.items.map((l) => [l.item.id, l]));
  const waiting = new Map(data.waiting.map((w) => [w.item.id, w]));
  const orders = new Map(data.items.map((l) => [l.item.orderId, l.item.order]));
  // Javondagi va hali qabul qilinmagan buyumlar doska so'rovida yo'q.
  const items = await openItemsOf(manager, companyId, [...orders.keys()]);

  const rows = [...orders.values()].map((order) => {
    const own = items.filter((i) => i.orderId === order.id);
    const deadline = effectiveDeadline(order);
    // «Shoshilinch» — alohida belgi; holat esa muddatdan, aks holda haftaga
    // va'da qilingani ham «bugun boshlansin» bo'lib qolardi.
    const byDate = { ...order, isUrgent: false } as Order;
    const facts = own.map((item) => {
      const entry = live.get(item.id);
      const kindKey = item.service ? serviceGroupKey(item.service) : '';
      const start = entry
        ? startOfItem({
            item: entry.item,
            order: byDate,
            service: entry.item.service,
            required: entry.required,
            works: entry.works,
            pace,
            now,
          })
        : null;
      const overrun = Boolean(
        entry?.delay?.stage === 'active' && entry.delay.late,
      );
      return {
        item,
        entry,
        kindKey,
        kindName: item.service ? serviceBaseItemName(item.service) : '—',
        status: item.itemStatus,
        step: entry?.step ?? null,
        workName: entry?.work?.name ?? null,
        packagedAt: item.packagedAt,
        waiting: waiting.has(item.id),
        known: Boolean(start?.exact) && !overrun,
        start,
        readyBy: entry
          ? earliestReady({
              path: itemPathOf(
                entry.item,
                entry.required,
                entry.works,
                entry.item.service?.dryingMinutes,
                now.getTime(),
              ),
              kind: kindKey,
              pace,
              delay: entry.delay,
              dryReadyAt: entry.item.dryReadyAt,
              dryingMinutes: entry.item.service?.dryingMinutes,
              now,
            })
          : null,
      };
    });
    type Fact = (typeof facts)[number];

    const stateOf = (group: Fact[]): OrderPartState => {
      const { entry, status } = group[0];
      if (entry?.step) {
        const dry = group.map((f) => f.entry!.item.dryReadyAt?.getTime() ?? 0);
        return {
          type: 'step',
          step: entry.step,
          workName: group[0].workName,
          started: isStarted(group[0]),
          late: group.some((f) => f.entry!.delay?.late),
          dryUntil:
            entry.step === 'drying' && Math.min(...dry) > 0
              ? new Date(Math.max(...dry)).toISOString()
              : null,
        };
      }
      if (!isSplittable(status)) return { type: 'status', status };
      const racks = [
        ...new Set(group.map((f) => f.item.rackNumber).filter(Boolean)),
      ];
      return { type: 'ready', place: racks.length ? racks.join(', ') : null };
    };
    const isStarted = (f: Fact) =>
      Boolean(f.entry?.works.some((w) => !w.doneAt));
    // Turli joydagi buyumlar alohida qator: «2 ta tayyor», «1 ta qadoqlanmoqda».
    const where = (f: Fact) =>
      f.entry?.step
        ? `${f.entry.step}|${f.workName}|${isStarted(f)}`
        : isSplittable(f.status)
          ? 'ready'
          : f.status;

    const parts = new Map<string, Fact[]>();
    for (const f of facts) {
      const line = lines.length
        ? (washLineOf(f.item.service, lines)?.id ?? 'none')
        : 'all';
      const key = `${line}|${f.kindKey}|${where(f)}`;
      parts.set(key, [...(parts.get(key) ?? []), f]);
    }
    const ready = facts.filter((f) => isReadyInWorkshop(f.status)).length;
    const signal = orderSignal(facts, deadline, now);
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? '—',
      orderType: order.orderType,
      isUrgent: Boolean(order.isUrgent),
      deadlineAt: deadline ? deadline.toISOString() : null,
      urgency: deadlineUrgencyOf(deadline, now),
      due: orderDueOf(deadline, now),
      state: orderStateOf(facts, deadline, now),
      partial: ready > 0 && ready < facts.length,
      lineCount: new Set([...parts.keys()].map((k) => k.split('|')[0])).size,
      parts: [...parts].map(([key, group]) => ({
        lineId: key.split('|')[0],
        kindName: group[0].kindName,
        itemKind: group[0].item.service?.itemKind ?? null,
        count: group.length,
        state: stateOf(group),
      })),
      signal,
      solve: signal ? solutionsOf(order, deadline, facts) : null,
    };
  });

  /** «Yechim tanlash»: shu buyurtmada nima qilsa BO'LADI. */
  function solutionsOf(
    order: Order,
    deadline: Date | null,
    facts: {
      item: OrderItem;
      status: string;
      kindName: string;
      readyBy: Date | null;
    }[],
  ) {
    const notBefore = Math.max(...facts.map((f) => +(f.readyBy ?? 0)));
    return {
      /** Bundan oldin tayyor bo'lolmaydi: yangi vaqt oynasidagi ogohlantirish. */
      notBefore:
        notBefore > now.getTime()
          ? halfHourUp(new Date(notBefore)).toISOString()
          : null,
      // Buyurtma sahifasidagi bo'lish oynasi bilan bir shart.
      canSplit: facts.some((f) => isSplittable(f.status)),
      // Muddat yetkazish vaqtidan bo'lsa, tayyor bo'lish kunini surish foydasiz.
      byDelivery: Boolean(
        deadline && deadline.getTime() !== order.promisedAt?.getTime(),
      ),
      toStart: facts
        .flatMap(({ item, kindName }) => {
          const w = waiting.get(item.id);
          if (!w) return [];
          const job: PaceJob =
            w.job === 'work' ? paceWork(w.work!.name) : w.job;
          return [
            {
              itemId: item.id,
              shortId: item.shortId,
              kindName,
              itemKind: item.service?.itemKind ?? null,
              serviceName: item.service?.name ?? kindName,
              job: w.job,
              workId: w.job === 'work' ? w.work!.id : null,
              workName: w.job === 'work' ? w.work!.name : null,
              lineId: w.lineId,
              free: data.staffOf(job, w).free,
            },
          ];
        })
        .sort((a, b) =>
          a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
        ),
    };
  }

  rows.sort((a, b) => compareOrderDay(a, b) || compareByQueueOrder(a, b));
  return { orders: rows };
}
