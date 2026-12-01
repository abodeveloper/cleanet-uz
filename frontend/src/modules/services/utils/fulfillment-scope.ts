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

export type OrderTypeValue = 'standard' | 'express';

/** Narx qaysi buyurtma uchun: bajarish turi yoki buyurtmaning o'zi (+ standart/tezkor). */
export type CatalogPriceMode =
  | OrderFulfillmentMode
  | { fulfillmentMode?: OrderFulfillmentMode | null; orderType?: OrderTypeValue | null }
  | null
  | undefined;

const filled = (v: string | null | undefined): v is string => v != null && v !== '';

/**
 * Katalog narxi buyurtmaga qarab: joyida yuvishda `onSitePricePerUnit`,
 * sexdagi TEZKOR buyurtmada `expressPricePerUnit` (berilgan bo'lsa), aks
 * holda asosiy narx. Backenddagi `catalogUnitPrice` (`order-pricing.util.ts`)
 * bilan bir xil qoida.
 */
export function catalogUnitPrice(
  service: {
    pricePerUnit: string;
    onSitePricePerUnit?: string | null;
    expressPricePerUnit?: string | null;
  },
  mode: CatalogPriceMode,
): string {
  const fulfillmentMode = typeof mode === 'object' ? mode?.fulfillmentMode : mode;
  const orderType = typeof mode === 'object' ? mode?.orderType : null;
  if (fulfillmentMode === 'on_site') {
    return filled(service.onSitePricePerUnit) ? service.onSitePricePerUnit : service.pricePerUnit;
  }
  if (orderType === 'express' && filled(service.expressPricePerUnit)) {
    return service.expressPricePerUnit;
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
    expressPricePerUnit?: string | null;
  },
>(
  services: T[],
  mode: OrderFulfillmentMode,
  orderType?: OrderTypeValue | null,
): T[] {
  return filterServicesForFulfillment(services, mode).map((s) => ({
    ...s,
    pricePerUnit: catalogUnitPrice(s, { fulfillmentMode: mode, orderType }),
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
