import { In, type EntityManager, type SelectQueryBuilder } from 'typeorm';
import type { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import type { Service } from '../../entities/service.entity';
import { serviceGroupKey } from '../settings/service-catalog';
import { itemPathOf } from './item-path.util';
import {
  countStarts,
  itemStartOf,
  sortByStart,
  type ItemStart,
  type StartCounts,
} from './item-start.util';
import { requiredWorks, type ItemWork, type WorkRow } from './item-works.util';
import type { WorkshopPace } from './workshop-pace.util';

/** Bazadagi buyumning boshlash vaqti: yo'li, turi va quritishi xizmatidan. */
export function startOfItem(input: {
  item: OrderItem;
  order: Order;
  service: Service | null | undefined;
  required: ItemWork[];
  works: WorkRow[];
  pace: WorkshopPace;
  now?: Date;
}): ItemStart {
  const { item, order, service, required, works, pace } = input;
  const now = input.now ?? new Date();
  return itemStartOf({
    order,
    path: itemPathOf(
      item,
      required,
      works,
      service?.dryingMinutes,
      now.getTime(),
    ),
    kind: service ? serviceGroupKey(service) : '',
    pace,
    dryingMinutes: service?.dryingMinutes,
    now,
  });
}

/** Tartib uchun yetarli ustunlar — butun navbat o'qiladi, kartalar esa keyin. */
const RANK_COLUMNS = [
  'item.id',
  'item.orderId',
  'item.serviceId',
  'item.shortId',
  'item.itemStatus',
  'item.isRewash',
  'item.addons',
  'item.washedAt',
  'item.dryReadyAt',
  'item.dryingLocation',
  'order.id',
  'order.fulfillmentMode',
  'order.isUrgent',
  'order.orderType',
  'order.promisedAt',
  'order.readyAt',
  'order.pickedUpAt',
  'order.deliveryScheduledAt',
  'order.deliveryWindowEnd',
  'order.deliveryWindowKind',
  'order.serviceAddons',
  'order.createdAt',
  'service.id',
  'service.name',
  'service.itemName',
  'service.addons',
  'service.dryingMinutes',
];

export type RankedQueue = {
  ids: string[];
  starts: Map<string, ItemStart>;
  counts: StartCounts;
};

/**
 * Navbat tartibi SQL da emas: boshlash vaqti ish soatlari va me'yordan chiqadi.
 * `qb` — filtrlari qo'yilgan so'rov (`item`, `order`, `service`); o'zi o'zgarmaydi.
 */
export async function rankQueue(
  manager: EntityManager,
  companyId: string,
  qb: SelectQueryBuilder<OrderItem>,
  pace: WorkshopPace,
  now = new Date(),
): Promise<RankedQueue> {
  const items = await qb.clone().select(RANK_COLUMNS).getMany();
  const rows = items.length
    ? await manager.find(OrderItemWork, {
        where: { companyId, orderItemId: In(items.map((i) => i.id)) },
      })
    : [];
  const works = new Map<string, OrderItemWork[]>();
  for (const row of rows) {
    works.set(row.orderItemId, [...(works.get(row.orderItemId) ?? []), row]);
  }
  const starts = new Map(
    items.map((item) => {
      const own = works.get(item.id) ?? [];
      const { order, service } = item;
      const required = requiredWorks(
        item.serviceId,
        service?.addons,
        order,
        item.addons,
      );
      return [
        item.id,
        startOfItem({ item, order, service, required, works: own, pace, now }),
      ];
    }),
  );
  return {
    ids: sortByStart(items, (item) => ({
      start: starts.get(item.id)!,
      order: item.order,
      isRewash: item.isRewash,
      shortId: item.shortId,
    })).map((i) => i.id),
    starts,
    counts: countStarts([...starts.values()]),
  };
}
