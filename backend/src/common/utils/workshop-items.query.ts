import { In, type EntityManager } from 'typeorm';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { OrderFulfillmentMode, OrderLifecycleStatus } from '../enums';
import {
  serviceBaseItemName,
  serviceGroupKey,
} from '../settings/service-catalog';
import {
  itemDelay,
  itemStepOf,
  type ItemDelay,
  type ItemStep,
} from './item-step.util';
import { nextWork, requiredWorks, type ItemWork } from './item-works.util';
import { loadWorkshopPace } from './workshop-pace.query';
import type { WorkshopPace } from './workshop-pace.util';

/** Sexda ishi bor buyum holatlari. */
export const WORKSHOP_ITEM_STATUSES = [
  OrderLifecycleStatus.QUEUED,
  OrderLifecycleStatus.WASHING,
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
];

export type LiveItem = {
  item: OrderItem;
  kindKey: string;
  kindName: string;
  required: ItemWork[];
  works: OrderItemWork[];
  /** Hozirgi yoki quriganidan keyingi qo'shimcha ish. */
  work: ItemWork | null;
  step: ItemStep | null;
  delay: ItemDelay | null;
};

/**
 * Sexdagi HAMMA buyum: bosqichi va qancha turgani bilan. Doska, «Umumiy» va AI
 * tekshiruvi shu yerdan o'qiydi — har biri o'z so'rovini yozganda bitta buyum
 * birida «qotgan», ikkinchisida «joyida» chiqardi.
 */
export async function loadWorkshopItems(
  manager: EntityManager,
  companyId: string,
  now: number = Date.now(),
): Promise<{ items: LiveItem[]; pace: WorkshopPace }> {
  const pace = await loadWorkshopPace(manager, companyId);
  const rows = await manager
    .createQueryBuilder(OrderItem, 'item')
    .innerJoinAndSelect('item.order', 'order')
    .leftJoinAndSelect('order.customer', 'customer')
    .leftJoinAndSelect('item.service', 'service')
    .leftJoinAndSelect('item.washers', 'iw')
    .leftJoinAndSelect('iw.worker', 'iwWorker')
    .leftJoinAndSelect('item.packagers', 'ip')
    .leftJoinAndSelect('ip.worker', 'ipWorker')
    .where('item.companyId = :companyId', { companyId })
    .andWhere('order.fulfillmentMode = :workshopMode', {
      workshopMode: OrderFulfillmentMode.WORKSHOP,
    })
    .andWhere('item.itemStatus IN (:...statuses)', {
      statuses: WORKSHOP_ITEM_STATUSES,
    })
    .orderBy('item.updatedAt', 'DESC')
    .getMany();
  const works = rows.length
    ? await manager.find(OrderItemWork, {
        where: { companyId, orderItemId: In(rows.map((i) => i.id)) },
      })
    : [];
  const byItem = new Map<string, OrderItemWork[]>();
  for (const row of works) {
    byItem.set(row.orderItemId, [...(byItem.get(row.orderItemId) ?? []), row]);
  }
  return {
    pace,
    items: rows.map((item): LiveItem => {
      const own = byItem.get(item.id) ?? [];
      const required = requiredWorks(
        item.serviceId,
        item.service?.addons,
        item.order,
        item.addons,
      );
      const work = nextWork(item.itemStatus, required, own);
      const step = itemStepOf(item, work !== null, own, now);
      const kindKey = item.service ? serviceGroupKey(item.service) : '';
      return {
        item,
        kindKey,
        kindName: item.service ? serviceBaseItemName(item.service) : '—',
        required,
        works: own,
        work,
        step,
        delay: itemDelay(item, {
          pace,
          kind: kindKey,
          work,
          workStartedAt: own.find((w) => !w.doneAt)?.startedAt,
          works: own,
          now,
        }),
      };
    }),
  };
}
