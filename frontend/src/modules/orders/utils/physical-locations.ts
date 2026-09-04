/**
 * Buyum/buyurtmaning jismoniy joylari — backend katalogi bilan bir xil kodlar.
 * Ko'rsatishda har doim «nima + qiymat» (masalan «Quritish joyi: 2-qator»).
 */
export type PhysicalLocationCode =
  | 'intake_location'
  | 'drying_location'
  | 'packaging_rack'
  | 'warehouse_location';

export interface PhysicalLocationEntry {
  code: PhysicalLocationCode;
  value: string;
}

export interface ItemPhysicalLocationSource {
  intakeLocation?: string | null;
  dryingLocation?: string | null;
  rackNumber?: string | null;
}

export interface CollectItemPhysicalLocationsOptions {
  /** Berilsa — faqat joriy bosqichga mos joylar ko‘rsatiladi (eski qiymatlar yashiriladi). */
  itemStatus?: string | null;
}

/** Sexdagi qabul joyi navbatda / yuvishda dolzarb (qadoqlovchi uchun emas). */
const INTAKE_RELEVANT_STATUSES = new Set(['queued', 'washing', 'pending_intake']);

/** Quritish joyi faqat yuvilgan / qadoqlash bosqichida dolzarb. */
const DRYING_RELEVANT_STATUSES = new Set(['washed', 'packaging']);

/** Javon raqami qadoqlangandan keyin dolzarb. */
const RACK_RELEVANT_STATUSES = new Set([
  'packaged',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
  'pending_storage',
  'in_storage',
]);

export interface OrderPhysicalLocationSource {
  warehouseLocation?: string | null;
}

/** Ko‘rsatish yorlig‘i — bosqich aniq bo‘lsin (sozlamadagi qisqa nom emas). */
export function physicalLocationLabelKey(code: PhysicalLocationCode): string {
  return `orderDetail.physicalLocationLabels.${code}`;
}

function pushIfValue(
  list: PhysicalLocationEntry[],
  code: PhysicalLocationCode,
  raw?: string | null,
) {
  const value = raw?.trim();
  if (value) list.push({ code, value });
}

/** Jarayon tartibida: qabul → quritish → javon. */
export function collectItemPhysicalLocations(
  item: ItemPhysicalLocationSource,
  options?: CollectItemPhysicalLocationsOptions,
): PhysicalLocationEntry[] {
  const status = options?.itemStatus ?? null;
  const filterByStatus = status != null && status !== '';

  const entries: PhysicalLocationEntry[] = [];
  if (
    !filterByStatus ||
    INTAKE_RELEVANT_STATUSES.has(status!)
  ) {
    pushIfValue(entries, 'intake_location', item.intakeLocation);
  }

  if (
    !filterByStatus ||
    DRYING_RELEVANT_STATUSES.has(status!)
  ) {
    pushIfValue(entries, 'drying_location', item.dryingLocation);
  }

  if (!filterByStatus || RACK_RELEVANT_STATUSES.has(status!)) {
    pushIfValue(entries, 'packaging_rack', item.rackNumber);
  }

  return entries;
}

/** Buyurtma darajasidagi ombor joyi (alohida qator). */
export function collectOrderPhysicalLocations(
  order: OrderPhysicalLocationSource,
): PhysicalLocationEntry[] {
  const entries: PhysicalLocationEntry[] = [];
  pushIfValue(entries, 'warehouse_location', order.warehouseLocation);
  return entries;
}

export function formatPhysicalLocationLine(
  t: (key: string) => string,
  entry: PhysicalLocationEntry,
): string {
  return `${t(physicalLocationLabelKey(entry.code))}: ${entry.value}`;
}
