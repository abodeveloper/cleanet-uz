import { toNumberValue } from '@/lib/number-format';
import type { OrderFormService } from '../types/order.types';

type FormNumeric = string | number | null | undefined;

function toFormString(value: FormNumeric): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function calculateItemArea(width: FormNumeric, length: FormNumeric): number | null {
  const widthStr = toFormString(width);
  const lengthStr = toFormString(length);
  const w = toNumberValue(widthStr);
  const l = toNumberValue(lengthStr);

  if (!widthStr.trim() || !lengthStr.trim() || w === null || l === null || w <= 0 || l <= 0) {
    return null;
  }

  return roundMoney(w * l);
}

export function parseItemQuantity(quantity: FormNumeric): number | null {
  const quantityStr = toFormString(quantity);
  const qty = toNumberValue(quantityStr);

  if (!quantityStr.trim() || qty === null || qty <= 0 || !Number.isInteger(qty)) {
    return null;
  }

  return qty;
}

export function calculateItemLineTotal(
  service: Pick<OrderFormService, 'unitType' | 'pricePerUnit'>,
  width: FormNumeric,
  length: FormNumeric,
  quantity: FormNumeric,
): number | null {
  const price = toNumberValue(service.pricePerUnit);
  if (price === null || price < 0) return null;

  if (service.unitType === 'sq_meter') {
    const area = calculateItemArea(width, length);
    if (area === null) return null;
    return roundMoney(area * price);
  }

  // kg — vazn yuvishdan oldin o'lchanadi, buyurtma yaratishda narx kutiladi.
  if (service.unitType === 'kg') {
    return null;
  }

  const qty = parseItemQuantity(quantity);
  if (qty === null) return null;
  return roundMoney(price * qty);
}

export function calculateOrderTotal(
  items: Array<{
    serviceId: string;
    width: FormNumeric;
    length: FormNumeric;
    quantity: FormNumeric;
  }>,
  services: OrderFormService[],
): number {
  return roundMoney(
    items.reduce((sum, item) => {
      const service = services.find((s) => s.id === item.serviceId);
      if (!service) return sum;

      const lineTotal = calculateItemLineTotal(
        service,
        item.width,
        item.length,
        item.quantity ?? '1',
      );

      if (lineTotal === null || !Number.isFinite(lineTotal)) return sum;
      return sum + lineTotal;
    }, 0),
  );
}
