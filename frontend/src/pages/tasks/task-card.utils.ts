import type { DriverTask, DriverTaskItem, QueueItem } from '@/modules/orders';
import { formatMeasureValue, formatMoney, formatSqMeterLabel } from '@/lib/utils';
import {
  computeItemLineTotal,
  hasCustomUnitPrice,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
  type ServicePriceOverride,
} from '@/lib/order-pricing';

/** Buyum yuvish bosqichidan o'tgan (qayta yuvib bo'lingan) holatlar. */
export const REWASHED_STATUSES = [
  'washed',
  'packaging',
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
];

export function formatItemMeasure(
  item: Pick<
    DriverTaskItem,
    'unitType' | 'quantity' | 'area' | 'width' | 'length'
  >,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  if (item.unitType === 'piece') {
    return t('tasks.fields.pieceCount', { count: item.quantity ?? 1 });
  }
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : t('tasks.fields.measurePending');
  }
  const label = formatSqMeterLabel({
    width: item.width,
    length: item.length,
    area: item.area,
  });
  return label || t('tasks.fields.measurePending');
}

export function isDeliveryCompleted(task: DriverTask) {
  return (
    task.items.length > 0 &&
    task.items.every((item) => item.itemStatus === 'completed')
  );
}

export function getDriverTaskStatusKey(
  task: DriverTask,
  phase: 'pickup' | 'delivery',
  stage?: string,
): string {
  if (phase === 'pickup') {
    if (stage === 'picked_up') return 'driver_pickup_done';
    if (task.status === 'in_transit') return 'driver_pickup_en_route';
    return 'driver_pickup_pending';
  }
  if (task.status === 'ready_for_delivery') return 'driver_delivery_scheduled';
  if (isDeliveryCompleted(task) || stage === 'delivered') return 'driver_delivery_done';
  if (task.status === 'out_for_delivery') return 'driver_delivery_en_route';
  return task.status;
}

export function pickupItemMeasure(item: DriverTaskItem): string | null {
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : null;
  }
  const label = formatSqMeterLabel({
    width: item.width,
    length: item.length,
    area: item.area,
  });
  if (label) return label;
  const areaOnly = formatMeasureValue(item.area);
  return areaOnly ? `${areaOnly} m²` : null;
}

export function formatItemUnitPriceLine(
  unitPrice: string | null | undefined,
  unitType: string | null | undefined,
): string | null {
  if (unitPrice == null || unitPrice === '') return null;
  const price = formatMoney(unitPrice);
  if (unitType === 'sq_meter') return `${price} / m²`;
  if (unitType === 'kg') return `${price} / kg`;
  if (unitType === 'piece') return `${price} / dona`;
  return price;
}

export type TaskCardPricedItem = {
  serviceId?: string;
  unitType?: string | null;
  servicePricePerUnit?: string | null;
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
};

export function taskItemUnitPriceLine(
  item: TaskCardPricedItem,
  servicePriceOverrides?: ServicePriceOverride[] | null,
): string | null {
  if (!item.unitType || !item.servicePricePerUnit) return null;
  const effective = resolveEffectiveUnitPrice(
    { serviceId: item.serviceId, unitPrice: item.unitPrice },
    { unitType: item.unitType, pricePerUnit: item.servicePricePerUnit },
    servicePriceOverrides,
  );
  if (effective == null || Number.isNaN(effective)) return null;
  return formatItemUnitPriceLine(String(effective), item.unitType);
}

export function readyItemLineTotal(
  item: TaskCardPricedItem,
  servicePriceOverrides?: ServicePriceOverride[] | null,
): number | null {
  if (!item.unitType || !item.servicePricePerUnit) return null;
  return computeItemLineTotal(
    {
      serviceId: item.serviceId,
      unitPrice: item.unitPrice,
      area: item.area,
      quantity: item.quantity,
    },
    { unitType: item.unitType, pricePerUnit: item.servicePricePerUnit },
    servicePriceOverrides,
  );
}

export function queueItemPricedService(item: QueueItem) {
  if (!item.catalogUnitPrice || !item.unitType) return undefined;
  return { pricePerUnit: item.catalogUnitPrice, unitType: item.unitType };
}

export function queueItemEffectiveUnitPrice(item: QueueItem): number | null {
  const service = queueItemPricedService(item);
  if (!service) return null;
  return resolveEffectiveUnitPrice(
    { serviceId: item.serviceId, unitPrice: item.unitPrice },
    service,
    item.servicePriceOverrides,
  );
}

export function queueItemHasCustomPrice(item: QueueItem): boolean {
  const service = queueItemPricedService(item);
  if (!service) return false;
  return hasCustomUnitPrice(
    { serviceId: item.serviceId, unitPrice: item.unitPrice },
    service,
    item.servicePriceOverrides,
  );
}

export function formatQueueItemUnitPriceValue(item: QueueItem): string {
  const effective = queueItemEffectiveUnitPrice(item);
  return effective != null && !Number.isNaN(effective) ? String(effective) : '';
}
