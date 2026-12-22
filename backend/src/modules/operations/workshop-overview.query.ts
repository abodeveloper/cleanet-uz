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
import type { ItemStep } from '../../common/utils/item-step.util';
import { isWorkshopLeg } from '../../common/utils/service-addons.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import type { WorkshopPace } from '../../common/utils/workshop-pace.util';
import { washLineOf } from '../../common/utils/workshop-worker';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Service } from '../../entities/service.entity';
import {
  earliestReady,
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

/** Katakdagi belgi: shu turni hozir nima ushlab turibdi. */
export type OrderCellState =
  | {
      type: 'step';
      step: ItemStep;
      workName: string | null;
      /** Qo'shimcha ish boshlanganmi: «dazmol kutyapti» emas, «dazmolda». */
      started: boolean;
      late: boolean;
    }
  | { type: 'ready'; place: string | null }
  | { type: 'status'; status: OrderLifecycleStatus };

const STEP_ORDER: ItemStep[] = [
  'before_work',
  'wash_queue',
  'washing',
  'drying',
  'after_work',
  'pack_queue',
  'packaging',
];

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

/** Sexdagi buyurtmalar: har bo'limda nechtasi tayyor, qolgani qayerda. */
export async function loadWorkshopOrders(
  manager: EntityManager,
  data: {
    companyId: string;
    now: Date;
    items: LiveItem[];
    lines: { id: string; name: string }[];
    pace: WorkshopPace;
  },
) {
  const { companyId, now, lines, pace } = data;
  const live = new Map(data.items.map((l) => [l.item.id, l]));
  const orders = new Map(data.items.map((l) => [l.item.orderId, l.item.order]));
  // Javondagi va hali qabul qilinmagan buyumlar doska so'rovida yo'q.
  const items = await openItemsOf(manager, companyId, [...orders.keys()]);

  const rows = [...orders.values()].map((order) => {
    const own = items.filter((i) => i.orderId === order.id);
    const deadline = effectiveDeadline(order);
    const facts = own.map((item) => {
      const entry = live.get(item.id);
      const kindKey = item.service ? serviceGroupKey(item.service) : '';
      return {
        item,
        entry,
        kindKey,
        kindName: item.service ? serviceBaseItemName(item.service) : '—',
        status: item.itemStatus,
        step: entry?.step ?? null,
        workName: entry?.work?.name ?? null,
        packagedAt: item.packagedAt,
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

    const stateOf = (group: Fact[]): OrderCellState => {
      const working = group.filter((f) => f.entry?.step);
      if (working.length) {
        // Uzoq turib qolgani birinchi, keyin eng orqadagisi.
        const last = working.reduce((a, b) => {
          const late =
            Number(b.entry!.delay?.late ?? false) -
            Number(a.entry!.delay?.late ?? false);
          const behind =
            STEP_ORDER.indexOf(a.step!) - STEP_ORDER.indexOf(b.step!);
          return late > 0 || (late === 0 && behind > 0) ? b : a;
        });
        return {
          type: 'step',
          step: last.step!,
          workName: last.workName,
          started: last.entry!.works.some((w) => !w.doneAt),
          late: last.entry!.delay?.late ?? false,
        };
      }
      const other = group.find((f) => !isSplittable(f.status));
      if (other) return { type: 'status', status: other.status };
      const racks = [
        ...new Set(group.map((f) => f.item.rackNumber).filter(Boolean)),
      ];
      return { type: 'ready', place: racks.length ? racks.join(', ') : null };
    };

    const cells = new Map<string, Fact[]>();
    for (const f of facts) {
      const line = lines.length
        ? (washLineOf(f.item.service, lines)?.id ?? 'none')
        : 'all';
      const key = `${line}|${f.kindKey}`;
      cells.set(key, [...(cells.get(key) ?? []), f]);
    }
    const ready = facts.filter((f) => isReadyInWorkshop(f.status)).length;
    const lineCount = new Set([...cells.keys()].map((k) => k.split('|')[0]))
      .size;
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? '—',
      orderType: order.orderType,
      isUrgent: Boolean(order.isUrgent),
      deadlineAt: deadline ? deadline.toISOString() : null,
      urgency: deadlineUrgencyOf(deadline, now),
      partial: ready > 0 && ready < facts.length,
      lineCount,
      cells: [...cells].map(([key, group]) => ({
        lineId: key.split('|')[0],
        kindName: group[0].kindName,
        itemKind: group[0].item.service?.itemKind ?? null,
        ready: group.filter((f) => isReadyInWorkshop(f.status)).length,
        total: group.length,
        state: stateOf(group),
      })),
      signal: orderSignal(facts, deadline, now),
    };
  });
  rows.sort(compareByQueueOrder);
  return { orders: rows };
}
