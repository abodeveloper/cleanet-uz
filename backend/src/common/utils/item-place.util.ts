import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { OrderLifecycleStatus } from '../enums';
import { DEFAULT_AREA_ID, type PlaceStage } from '../settings/place-areas';
import { intakePlaceOf } from './intake-place.util';

/**
 * Qadoqlash javonida JISMONAN turgan buyum. `packaging` ataylab yo'q: javon
 * oldindan belgilangan bo'lsa ham buyum hali qadoqlovchining qo'lida.
 * `ready_for_delivery` BOR: yetkazish rejalashtirilgani uni javondan olmaydi.
 */
export const RACK_PLACED_STATUSES = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
];

/** Tsexda ishi tugagan, lekin hali binodan chiqmagan buyum. */
export const READY_IN_BUILDING_STATUSES = [
  ...RACK_PLACED_STATUSES,
  OrderLifecycleStatus.IN_STORAGE,
];

export type ItemPlaceStage = PlaceStage | 'warehouse';

type PlaceItem = Pick<
  OrderItem,
  | 'itemStatus'
  | 'intakeLocation'
  | 'intakeAreaId'
  | 'dryingLocation'
  | 'dryingAreaId'
  | 'rackNumber'
  | 'rackAreaId'
>;
type PlaceOrder = Pick<
  Order,
  'intakeLocation' | 'storedAt' | 'warehouseLocation' | 'workshopReleasedAt'
>;

/** Belgi — `stored_at`: joy maydoni o'chirilgan korxonada ham gilam omborda. */
export const isInWarehouse = (order: PlaceOrder) =>
  !order.workshopReleasedAt &&
  Boolean(order.storedAt || order.warehouseLocation?.trim());

/**
 * Buyumning joyi HOZIR qaysi bosqichniki. `null` — joyda emas: qadoqlovchining
 * qo'lida yoki binodan chiqqan.
 */
export function placeStageOf(
  item: Pick<OrderItem, 'itemStatus'>,
  order: PlaceOrder,
): ItemPlaceStage | null {
  switch (item.itemStatus) {
    case OrderLifecycleStatus.QUEUED:
    case OrderLifecycleStatus.WASHING:
      return 'intake';
    case OrderLifecycleStatus.WASHED:
      return 'drying';
    default:
      if (
        order.workshopReleasedAt ||
        !READY_IN_BUILDING_STATUSES.includes(item.itemStatus)
      ) {
        return null;
      }
      return isInWarehouse(order) ||
        item.itemStatus === OrderLifecycleStatus.IN_STORAGE
        ? 'warehouse'
        : 'rack';
  }
}

/** Shu bosqichda yozilgan joy; yozilmagan bo'lsa `null`. */
export function itemPlaceOf(
  item: PlaceItem,
  order: PlaceOrder,
): { stage: ItemPlaceStage; areaId: string; code: string } | null {
  const stage = placeStageOf(item, order);
  if (!stage) return null;
  const [code, areaId] =
    stage === 'intake'
      ? [
          intakePlaceOf(item, order),
          // Buyurtma darajasidagi joy — doim «Umumiy»da.
          item.intakeLocation ? item.intakeAreaId : null,
        ]
      : stage === 'drying'
        ? [item.dryingLocation, item.dryingAreaId]
        : stage === 'rack'
          ? [item.rackNumber, item.rackAreaId]
          : [order.warehouseLocation, null];
  const clean = code?.trim();
  return clean
    ? { stage, areaId: areaId ?? DEFAULT_AREA_ID, code: clean }
    : null;
}
