import {
  OrderDiscountType,
  OrderFulfillmentMode,
  ServiceUnitType,
} from '../enums';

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
  /** Joyida yuvish narxi; bo'sh = sex narxi bilan bir xil. */
  onSitePricePerUnit?: string | null;
  unitType: ServiceUnitType;
}

/**
 * Katalog narxi buyurtmaning BAJARISH TURIGA qarab: joyida yuvishda
 * `onSitePricePerUnit` (berilgan bo'lsa), aks holda asosiy narx.
 * Katalogdan narx o'qiydigan har joy SHU funksiyani chaqirsin — aks holda
 * joyida yuvish buyurtmasi jimgina sex narxida baholanardi.
 */
export function catalogUnitPrice(
  service: Pick<PricedServiceInput, 'pricePerUnit' | 'onSitePricePerUnit'>,
  fulfillmentMode: OrderFulfillmentMode | null | undefined,
): number {
  if (
    fulfillmentMode === OrderFulfillmentMode.ON_SITE &&
    service.onSitePricePerUnit != null &&
    service.onSitePricePerUnit !== ''
  ) {
    return Number(service.onSitePricePerUnit);
  }
  return Number(service.pricePerUnit);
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

/**
 * API javobidagi katalog narxi maydoni — buyurtma rejimi bo'yicha HAL
 * QILINGAN. Mijoz xom `pricePerUnit` ni olib o'zi tanlasa, har ekranda
 * rejimni unutish xavfi bor edi.
 */
export function catalogUnitPriceField(
  service:
    | Pick<PricedServiceInput, 'pricePerUnit' | 'onSitePricePerUnit'>
    | null
    | undefined,
  fulfillmentMode: OrderFulfillmentMode | null | undefined,
): string | null {
  if (!service) return null;
  return catalogUnitPrice(service, fulfillmentMode).toFixed(2);
}

export function resolveItemUnitPrice(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides: ServicePriceOverride[] | null | undefined,
  serviceId: string | undefined,
  fulfillmentMode: OrderFulfillmentMode | null | undefined,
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
  return catalogUnitPrice(service, fulfillmentMode);
}

export function computeItemLineTotal(
  item: PricedItemInput,
  service: PricedServiceInput,
  overrides: ServicePriceOverride[] | null | undefined,
  serviceId: string | undefined,
  fulfillmentMode: OrderFulfillmentMode | null | undefined,
): number {
  const unitPrice = resolveItemUnitPrice(
    item,
    service,
    overrides,
    serviceId,
    fulfillmentMode,
  );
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
