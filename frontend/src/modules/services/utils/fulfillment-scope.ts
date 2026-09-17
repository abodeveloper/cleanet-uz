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
