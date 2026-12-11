import { formatNumber } from '@/lib/number-format';
export interface ServicePriceOverride {
  serviceId: string;
  unitPrice: string;
}

export interface PricedItemInput {
  serviceId?: string;
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
  /**
   * O'z qo'shimcha ishi bor buyumda kelishilgan (xizmat) narxiga tuzatish —
   * server `itemAddonShift`. Buyurtma sahifasida `itemAddonShift` (shu fayl).
   */
  addonShift?: number | null;
  /** Pullik ishlar — donasiga narxlangani (`per`) qator summasiga alohida qo'shiladi. */
  works?: PaidWork[] | null;
}

export type PaidWork = { name: string; price: number; per?: 'piece' };

/** Server `itemAddonShift` bilan bir xil: buyum o'z ishi bilan → kelishuvga tuzatish. */
export function itemAddonShift(
  item: { serviceId?: string | null; addons?: { price: string | number; per?: 'piece' }[] | null },
  orderAddons: { serviceId: string; price: string | number; per?: 'piece' }[] | null | undefined,
): number | null {
  if (item.addons == null) return null;
  const perUnit = (a: { per?: 'piece' }) => a.per !== 'piece';
  const own = item.addons.filter(perUnit).reduce((s, a) => s + (Number(a.price) || 0), 0);
  const agreed = (orderAddons ?? [])
    .filter((a) => a.serviceId === item.serviceId && perUnit(a))
    .reduce((s, a) => s + (Number(a.price) || 0), 0);
  return own - agreed;
}

export interface PricedServiceInput {
  pricePerUnit: string;
  unitType: string;
}

export function resolveCatalogUnitPrice(
  service: PricedServiceInput | undefined,
): number | null {
  if (!service) return null;
  return Number(service.pricePerUnit);
}

export function resolveEffectiveUnitPrice(
  item: PricedItemInput,
  service: PricedServiceInput | undefined,
  overrides?: ServicePriceOverride[] | null,
): number | null {
  // Xizmat-narx override'i (admin chegirmasi) buyum narxidan ustun turadi.
  // O'z ishi bor buyumda unga tuzatish qo'shiladi (`addonShift`).
  if (overrides?.length && item.serviceId) {
    const override = overrides.find((o) => o.serviceId === item.serviceId);
    if (override?.unitPrice) {
      return Number(override.unitPrice) + (item.addonShift ?? 0);
    }
  }
  if (item.unitPrice != null && item.unitPrice !== '') {
    return Number(item.unitPrice);
  }
  return resolveCatalogUnitPrice(service);
}

export function computeItemLineTotal(
  item: PricedItemInput,
  service: PricedServiceInput | undefined,
  overrides?: ServicePriceOverride[] | null,
): number | null {
  if (!service) return null;

  const unitPrice = resolveEffectiveUnitPrice(item, service, overrides);
  if (unitPrice == null || Number.isNaN(unitPrice)) return null;

  const pieceWorks = (item.works ?? [])
    .filter((w) => w.per === 'piece')
    .reduce((s, w) => s + w.price, 0);

  // sq_meter — maydon (m²), kg — vazn (kg): ikkalasi `area` maydonidagi kasrli
  // o'lchovga narxni ko'paytiradi.
  if (service.unitType === 'sq_meter' || service.unitType === 'kg') {
    if (!item.area) return null;
    const area = Number(item.area);
    if (!area || Number.isNaN(area)) return null;
    return area * unitPrice + pieceWorks;
  }

  if (service.unitType === 'piece') {
    return (unitPrice + pieceWorks) * Math.max(1, item.quantity ?? 1);
  }

  return null;
}

export function hasCustomUnitPrice(
  item: PricedItemInput,
  service: PricedServiceInput | undefined,
  overrides?: ServicePriceOverride[] | null,
): boolean {
  const catalog = resolveCatalogUnitPrice(service);
  const effective = resolveEffectiveUnitPrice(item, service, overrides);
  if (catalog == null || effective == null) return false;
  return Math.abs(catalog - effective) > 0.009;
}

/** Qabulda kelishilgan xizmat narxi (servicePriceOverrides). */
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

/** Forma inputi: avval kelishuv, yo‘q bo‘lsa katalog. */
export function defaultUnitPriceInput(
  serviceId: string | undefined,
  catalogPricePerUnit: string | number | null | undefined,
  overrides?: ServicePriceOverride[] | null,
): string {
  const agreed = resolveAgreedUnitPrice(serviceId, overrides);
  if (agreed != null) return String(agreed);
  if (catalogPricePerUnit == null || catalogPricePerUnit === '') return '';
  const n = Number(catalogPricePerUnit);
  return Number.isFinite(n) ? String(n) : '';
}

export function isUnitPriceAboveAgreed(
  unitPrice: string | number | null | undefined,
  serviceId: string | undefined,
  overrides?: ServicePriceOverride[] | null,
): boolean {
  const agreed = resolveAgreedUnitPrice(serviceId, overrides);
  if (agreed == null) return false;
  const raw =
    typeof unitPrice === 'string'
      ? unitPrice.trim() === ''
        ? null
        : Number(unitPrice)
      : unitPrice;
  if (raw == null || !Number.isFinite(raw)) return false;
  return raw > agreed + 0.009;
}

export function isPricePending(
  item: PricedItemInput,
  service: PricedServiceInput | undefined,
): boolean {
  if (!service) return true;
  if (service.unitType === 'sq_meter' || service.unitType === 'kg') {
    return !item.area;
  }
  if (service.unitType === 'piece') {
    return false;
  }
  return true;
}

/** m²/kg xizmatida maydon yoki vazn hali yo‘q — yakunlab bo‘lmaydi. */
export function needsPhysicalMeasure(
  unitType: string | null | undefined,
  area: string | number | null | undefined,
): boolean {
  if (unitType !== 'sq_meter' && unitType !== 'kg') return false;
  if (area == null || area === '') return true;
  const n = Number(area);
  return !Number.isFinite(n) || n <= 0;
}

/**
 * Buyurtma yakuniy summasi hali aniq emasmi.
 *
 * Backend o‘lchanmagan m²/kg qatorini 0 deb yig‘adi — UI shu qisman
 * raqamni «Yakuniy summa» deb ko‘rsatmasligi kerak. Chaqiruvchi faqat
 * TIRIK buyumlarni bersin (`liveItems` / terminal filtr).
 */
export type OrderPricingItemInput = {
  area?: string | null;
  quantity?: number | null;
  unitType?: string | null;
  servicePricePerUnit?: string | null;
  service?: PricedServiceInput | null;
};

export function isOrderPricingIncomplete(
  items: OrderPricingItemInput[],
): boolean {
  return items.some((item) => {
    const service =
      item.service ??
      (item.unitType &&
      item.servicePricePerUnit != null &&
      item.servicePricePerUnit !== ''
        ? {
            unitType: item.unitType,
            pricePerUnit: item.servicePricePerUnit,
          }
        : undefined);
    return isPricePending(
      { area: item.area, quantity: item.quantity },
      service ?? undefined,
    );
  });
}

/**
 * Avans oynasi uchun «qoldiq».
 * Jami hali aniq emas (o‘lchash kutilmoqda) bo‘lsa — 0: erkin summa, «Qoldiq» emas.
 */
export function resolveAdvanceRemaining(
  totalAmount: string | number | null | undefined,
  paidAmount: string | number | null | undefined,
  items: OrderPricingItemInput[],
): number {
  if (isOrderPricingIncomplete(items)) return 0;
  if (totalAmount == null || totalAmount === '') return 0;
  return Math.max(0, Number(totalAmount) - Number(paidAmount ?? 0));
}

/** Navbat kartalari / avans uchun buyum → narx tekshiruvi. */
export function orderItemsForPricingCheck(
  items: Array<{
    area?: string | null;
    quantity?: number | null;
    unitType?: string | null;
    servicePricePerUnit?: string | null;
    itemStatus?: string | null;
  }>,
): OrderPricingItemInput[] {
  return items
    .filter((item) => item.itemStatus !== 'cancelled' && item.itemStatus !== 'lost')
    .map(({ area, quantity, unitType, servicePricePerUnit }) => ({
      area,
      quantity,
      unitType,
      servicePricePerUnit,
    }));
}

/** Server `itemAddonsOf` bilan bir xil: buyumning pullik ishlari (narx tarkibi uchun). */
export function itemPaidWorks(
  item: { serviceId?: string | null; addons?: { name: string; price: string | number; per?: 'piece' }[] | null },
  orderAddons: { serviceId: string; name: string; price: string | number; per?: 'piece' }[] | null | undefined,
): PaidWork[] {
  const picked = item.addons ?? (orderAddons ?? []).filter((a) => a.serviceId === item.serviceId);
  return picked
    .map((a) => ({ name: a.name, price: Number(a.price) || 0, ...(a.per ? { per: a.per } : {}) }))
    .filter((a) => a.price > 0);
}

/** «15 000 yuvish + 1 000 yig'ib olish + 1 000 solib berish». */
export function priceBreakdownText(
  effective: number,
  works: PaidWork[],
  agreed: boolean,
  t: (key: string, opts?: Record<string, string | number>) => string,
): string {
  const wash = effective - works.filter((w) => w.per !== 'piece').reduce((s, w) => s + w.price, 0);
  return [
    t(agreed ? 'orderDetail.pricing.breakdownWashAgreed' : 'orderDetail.pricing.breakdownWash', {
      price: formatNumber(wash),
    }),
    ...works.map((w) =>
      w.per === 'piece'
        ? t('orderDetail.pricing.breakdownPiece', { price: formatNumber(w.price), name: w.name.toLocaleLowerCase() })
        : `${formatNumber(w.price)} ${w.name.toLocaleLowerCase()}`,
    ),
  ].join(' + ');
}
