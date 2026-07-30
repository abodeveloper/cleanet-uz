import { OrderLifecycleStatus, ServiceUnitType } from '../../common/enums';
import { computeItemLineTotal } from '../../common/utils/order-pricing.util';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { bullet, esc, line, muted, title } from './telegram-copy';

export const ORDER_STATUS_LABEL: Record<string, string> = {
  [OrderLifecycleStatus.PENDING]: 'Olib kelish kutilmoqda',
  [OrderLifecycleStatus.IN_TRANSIT]: "Yo'lda",
  [OrderLifecycleStatus.QUEUED]: 'Yuvilishi kerak',
  [OrderLifecycleStatus.WASHING]: 'Yuvilmoqda',
  [OrderLifecycleStatus.WASHED]: 'Yuvildi',
  [OrderLifecycleStatus.PACKAGING]: 'Qadoqlanmoqda',
  [OrderLifecycleStatus.PACKAGED]: 'Qadoqlandi',
  [OrderLifecycleStatus.PENDING_INTAKE]: 'Qabul qilinishi kutilmoqda',
  [OrderLifecycleStatus.PENDING_STORAGE]: "Omborga qo'yilmoqda",
  [OrderLifecycleStatus.IN_STORAGE]: 'Omborda',
  [OrderLifecycleStatus.READY_FOR_DELIVERY]: 'Yetkazishga tayyor',
  [OrderLifecycleStatus.OUT_FOR_DELIVERY]: 'Yetkazilmoqda',
  [OrderLifecycleStatus.COMPLETED]: 'Yetkazildi',
  [OrderLifecycleStatus.CANCELLED]: 'Bekor qilingan',
};

export function formatSom(value: string | number | null | undefined): string {
  const n = Math.round(Number(value ?? 0) || 0);
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so‘m`;
}

export function statusLabel(status: string): string {
  return ORDER_STATUS_LABEL[status] ?? status;
}

function formatMeasure(item: OrderItem): string {
  const unit = item.service?.unitType;
  if (unit === ServiceUnitType.SQ_METER) {
    const w = item.width != null ? Number(item.width) : null;
    const l = item.length != null ? Number(item.length) : null;
    const area = item.area != null ? Number(item.area) : null;
    if (w != null && l != null && Number.isFinite(w) && Number.isFinite(l)) {
      const areaPart =
        area != null && Number.isFinite(area) ? ` (${trimNum(area)} m²)` : '';
      return `${trimNum(w)}×${trimNum(l)} m${areaPart}`;
    }
    if (area != null && Number.isFinite(area)) return `${trimNum(area)} m²`;
    return 'o‘lcham kutilmoqda';
  }
  if (unit === ServiceUnitType.KG) {
    const kg = item.area != null ? Number(item.area) : null;
    if (kg != null && Number.isFinite(kg)) return `${trimNum(kg)} kg`;
    return 'vazn kutilmoqda';
  }
  if (unit === ServiceUnitType.PIECE) {
    return `${Math.max(1, item.quantity ?? 1)} dona`;
  }
  return '—';
}

function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function itemLineTotal(order: Order, item: OrderItem): number {
  if (!item.service) return 0;
  return computeItemLineTotal(
    item,
    item.service,
    order.servicePriceOverrides,
    item.serviceId,
  );
}

/** Ro‘yxat qatori: #1042 · Yuvilmoqda · 260 000 so‘m */
export function formatOrderListLine(order: Order): string {
  return `#${order.orderNumber} · ${statusLabel(order.status)} · ${formatSom(order.totalAmount)}`;
}

/** Mijoz uchun to‘liq buyurtma kartasi. */
export function formatCustomerOrderDetail(order: Order): string {
  const items = [...(order.items ?? [])].sort((a, b) =>
    a.shortId.localeCompare(b.shortId),
  );
  const total = Number(order.totalAmount) || 0;
  const paid = Number(order.paidAmount) || 0;
  const remaining = Math.max(0, total - paid);
  const subtotal = Number(order.subtotalAmount) || 0;
  const discount = Math.max(0, subtotal - total);

  const lines: string[] = [
    title('📦', `Buyurtma #${order.orderNumber}`),
    '',
    line('Joriy holat', statusLabel(order.status)),
  ];

  if (items.length === 0) {
    lines.push('', muted('Buyumlar hali kiritilmagan.'));
  } else {
    lines.push('', title('🧺', 'Buyumlar'));
    for (const item of items) {
      const name = item.service?.name ?? 'Xizmat';
      const measure = formatMeasure(item);
      const sum = formatSom(itemLineTotal(order, item));
      const itemStatus = statusLabel(item.itemStatus);
      lines.push(
        bullet(`${name} — ${measure}`),
        `   ${esc(sum)} · ${esc(itemStatus)}`,
      );
    }
  }

  lines.push('', title('💳', 'Hisob'));
  if (subtotal > 0 && discount > 0.5) {
    lines.push(line('Oraliq', formatSom(subtotal)));
    lines.push(line('Chegirma', `−${formatSom(discount)}`));
  }
  lines.push(line('Jami', formatSom(total)));
  lines.push(line('To‘langan', formatSom(paid)));
  if (remaining > 0.5) {
    lines.push(line('Qolgan qarz', formatSom(remaining)));
  } else if (total > 0) {
    lines.push(line('To‘lov', 'To‘liq to‘langan'));
  }

  const done = items.filter((i) =>
    [
      OrderLifecycleStatus.WASHED,
      OrderLifecycleStatus.PACKAGING,
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
      OrderLifecycleStatus.COMPLETED,
      OrderLifecycleStatus.IN_STORAGE,
      OrderLifecycleStatus.PENDING_STORAGE,
    ].includes(i.itemStatus),
  ).length;
  if (items.length > 1) {
    lines.push(
      '',
      muted(`Jarayon: ${done}/${items.length} buyum yuvishdan o‘tdi`),
    );
  }

  return lines.join('\n');
}
