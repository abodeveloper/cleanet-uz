/**
 * Buyurtma holati matni — sex va joyida uchun alohida.
 * DB dagi status kodlari bir xil; UI yorlig‘i fulfillmentMode ga bog‘liq.
 * Jadval, detail, filtr, hisobot — hammasi shu yordamchilar orqali.
 */

export function isOnSiteFulfillment(
  fulfillmentMode: string | null | undefined,
): boolean {
  return fulfillmentMode === 'on_site';
}

export function resolveOrderStatusLabels(
  fulfillmentMode: string | null | undefined,
  workshopLabels: Record<string, string>,
  onSiteLabels: Record<string, string>,
): Record<string, string> {
  if (isOnSiteFulfillment(fulfillmentMode)) {
    return { ...workshopLabels, ...onSiteLabels };
  }
  return workshopLabels;
}

export function resolveOrderStatusLabel(
  status: string,
  fulfillmentMode: string | null | undefined,
  workshopLabels: Record<string, string>,
  onSiteLabels: Record<string, string>,
): string {
  const map = resolveOrderStatusLabels(
    fulfillmentMode,
    workshopLabels,
    onSiteLabels,
  );
  return map[status] ?? status;
}

/** Holat filtri: joyida tanlanganda qisqa oqim; aralashda farqli yorliqlar qo'shma. */
export function buildOrderStatusFilterOptions(
  fulfillmentMode: string | null | undefined,
  workshopLabels: Record<string, string>,
  onSiteLabels: Record<string, string>,
  workshopValues: readonly string[],
  onSiteValues: readonly string[],
): { value: string; label: string }[] {
  if (fulfillmentMode === 'on_site') {
    return [...onSiteValues, 'cancelled'].map((value) => ({
      value,
      label:
        onSiteLabels[value] ??
        workshopLabels[value] ??
        value,
    }));
  }

  if (fulfillmentMode === 'workshop') {
    return workshopValues.map((value) => ({
      value,
      label: workshopLabels[value] ?? value,
    }));
  }

  return workshopValues.map((value) => {
    const workshop = workshopLabels[value] ?? value;
    const onSite = onSiteLabels[value];
    return {
      value,
      label: onSite && onSite !== workshop ? `${onSite} / ${workshop}` : workshop,
    };
  });
}
