export type ServiceFulfillmentScope = 'workshop' | 'on_site' | 'both';
export type OrderFulfillmentMode = 'workshop' | 'on_site';

/** Xizmat berilgan bajarish turiga mos keladimi. */
export function serviceMatchesFulfillment(
  scope: ServiceFulfillmentScope | null | undefined,
  mode: OrderFulfillmentMode,
): boolean {
  if (!scope || scope === 'both') return true;
  return scope === mode;
}

/** Buyurtma formasida faqat mos xizmatlar. */
export function filterServicesForFulfillment<
  T extends { fulfillmentScope?: ServiceFulfillmentScope | null },
>(services: T[], mode: OrderFulfillmentMode): T[] {
  return services.filter((s) =>
    serviceMatchesFulfillment(s.fulfillmentScope, mode),
  );
}

/**
 * Katalog narxi buyurtmaning bajarish turiga qarab: joyida yuvishda
 * `onSitePricePerUnit` (berilgan bo'lsa), aks holda asosiy (sex) narx.
 * Backenddagi `catalogUnitPrice` (`order-pricing.util.ts`) bilan bir xil qoida.
 */
export function catalogUnitPrice(
  service: { pricePerUnit: string; onSitePricePerUnit?: string | null },
  mode: OrderFulfillmentMode | null | undefined,
): string {
  if (
    mode === 'on_site' &&
    service.onSitePricePerUnit != null &&
    service.onSitePricePerUnit !== ''
  ) {
    return service.onSitePricePerUnit;
  }
  return service.pricePerUnit;
}

/**
 * Forma/karta uchun katalog: shu bajarish turiga mos xizmatlar, `pricePerUnit`
 * esa O'SHA turning narxi. Katalogni shu yerdan olgan ekran narxni qayta
 * tanlashi shart emas — aks holda joyida yuvishda sex narxi ko'rinardi.
 */
export function catalogForFulfillment<
  T extends {
    fulfillmentScope?: ServiceFulfillmentScope | null;
    pricePerUnit: string;
    onSitePricePerUnit?: string | null;
  },
>(services: T[], mode: OrderFulfillmentMode): T[] {
  return filterServicesForFulfillment(services, mode).map((s) => ({
    ...s,
    pricePerUnit: catalogUnitPrice(s, mode),
  }));
}

/** Ishchi haqi maydonlari — doiraga qarab. */
export function rateFieldsForScope(
  scope: ServiceFulfillmentScope | null | undefined,
): { washer: boolean; packager: boolean; onSiteWasher: boolean } {
  const s = scope ?? 'both';
  return {
    washer: s !== 'on_site',
    packager: s !== 'on_site',
    onSiteWasher: s !== 'workshop',
  };
}
