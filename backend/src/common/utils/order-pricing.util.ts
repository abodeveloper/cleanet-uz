import { OrderDiscountType, ServiceUnitType } from '../enums';

export interface ServicePriceOverride {
  serviceId: string;
  unitPrice: string;
}

export interface PricedItemInput {
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
}

export interface PricedServiceInput {
  pricePerUnit: string;
  unitType: ServiceUnitType;
}

export interface OrderDiscountInput {
  discountType?: OrderDiscountType;
  discountPercent?: string | number | null;
  discountValue?: string | number | null;
}

export function resolveOrderDiscountInputs(order: OrderDiscountInput): {
  percent: number;
  amount: number;
} {
  const percent = Number(order.discountPercent ?? 0) || 0;

  if (percent === 0 && order.discountType === OrderDiscountType.PERCENT) {
    return {
      percent: Number(order.discountValue ?? 0) || 0,
      amount: 0,
    };
  }

  if (percent === 0 && order.discountType === OrderDiscountType.AMOUNT) {
    return {
      percent: 0,
      amount: Number(order.discountValue ?? 0) || 0,
    };
  }

  return {
    percent,
    amount: Number(order.discountValue ?? 0) || 0,
  };
}

export function computeOrderDiscountBreakdown(
  subtotal: number,
  percent: number,
  amount: number,
) {
  const percentDeduction = percent > 0 ? subtotal * (percent / 100) : 0;
  const afterPercent = subtotal - percentDeduction;
  const amountDeduction = amount > 0 ? Math.min(amount, afterPercent) : 0;
  const total = Math.max(0, afterPercent - amountDeduction);

  return { total, percentDeduction, amountDeduction };
}

export function resolveAgreedUnitPrice(
  serviceId: string | undefined,
  overrides?: ServicePriceOverride[] | null,
): number | null {
  if (!serviceId || !overrides?.length) return null;
  const override = overrides.find((o) => o.serviceId === serviceId);
  if (!override?.unitPrice) return null;
  const price = Number(override.unitPrice);
  return Number.isFinite(price) ? price : null;
}

export function resolveItemUnitPrice(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides?: ServicePriceOverride[] | null,
  serviceId?: string,
): number {
  // Xizmat-narx override'i (admin buyurtmaga qo'llagan chegirma) buyum narxidan
  // ustun turadi — aks holda buyum narxi allaqachon o'rnatilgan bo'lsa (yetkazish
  // bosqichida) chegirma e'tiborsiz qolardi.
  if (overrides?.length && serviceId) {
    const override = overrides.find((o) => o.serviceId === serviceId);
    if (override?.unitPrice) {
      return Number(override.unitPrice);
    }
  }
  if (item.unitPrice != null && item.unitPrice !== '') {
    return Number(item.unitPrice);
  }
  return Number(service.pricePerUnit);
}

export function computeItemLineTotal(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides?: ServicePriceOverride[] | null,
  serviceId?: string,
): number {
  const unitPrice = resolveItemUnitPrice(item, service, overrides, serviceId);
  // SQ_METER — maydon (m²), KG — vazn (kg): ikkalasi ham `area` maydonida
  // saqlanadigan kasrli o'lchovga narxni ko'paytiradi.
  if (
    (service.unitType === ServiceUnitType.SQ_METER ||
      service.unitType === ServiceUnitType.KG) &&
    item.area
  ) {
    return Number(item.area) * unitPrice;
  }
  if (service.unitType === ServiceUnitType.PIECE) {
    return unitPrice * Math.max(1, item.quantity ?? 1);
  }
  return 0;
}

export function applyOrderDiscount(
  subtotal: number,
  discountTypeOrPercent: OrderDiscountType | number,
  discountValueOrAmount?: string | number | null,
): number {
  if (typeof discountTypeOrPercent === 'number') {
    const { total } = computeOrderDiscountBreakdown(
      subtotal,
      discountTypeOrPercent,
      Number(discountValueOrAmount ?? 0) || 0,
    );
    return total;
  }

  const { percent, amount } = resolveOrderDiscountInputs({
    discountType: discountTypeOrPercent,
    discountValue: discountValueOrAmount,
  });
  return computeOrderDiscountBreakdown(subtotal, percent, amount).total;
}

export function applyOrderDiscountFromOrder(
  subtotal: number,
  order: OrderDiscountInput,
): number {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  return computeOrderDiscountBreakdown(subtotal, percent, amount).total;
}
