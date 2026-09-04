export interface ServicePriceOverride {
  serviceId: string;
  unitPrice: string;
}

export interface PricedItemInput {
  serviceId?: string;
  unitPrice?: string | null;
  area?: string | null;
  quantity?: number | null;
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
  if (overrides?.length && item.serviceId) {
    const override = overrides.find((o) => o.serviceId === item.serviceId);
    if (override?.unitPrice) {
      return Number(override.unitPrice);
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

  // sq_meter — maydon (m²), kg — vazn (kg): ikkalasi `area` maydonidagi kasrli
  // o'lchovga narxni ko'paytiradi.
  if (service.unitType === 'sq_meter' || service.unitType === 'kg') {
    if (!item.area) return null;
    const area = Number(item.area);
    if (!area || Number.isNaN(area)) return null;
    return area * unitPrice;
  }

  if (service.unitType === 'piece') {
    return unitPrice * Math.max(1, item.quantity ?? 1);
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
