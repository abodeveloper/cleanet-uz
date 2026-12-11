/** Olib kelingan buyum qatorlari — tur, yaratish va payload (komponentsiz). */

export type PickupLine = {
  id: string;
  serviceId: string;
  quantity: string;
  width: string;
  length: string;
  /** Bitta buyum vazni, kg (kg xizmatda). Serverda `area`. */
  weight: string;
  unitPrice: string;
  /** Tahrirda: shu qator qaysi saqlangan buyum — server uni (va QR yorlig'ini) saqlaydi. */
  itemId?: string;
  /**
   * Qo'shimcha ishlar buyum bo'yicha: ish qatorning birinchi `count` ta
   * buyumiga. Yo'q — buyurtma kelishuviga ergashadi (server `lineAddons`).
   */
  addons?: { addonId: string; count: number }[];
};

/** Lokal qator id — HTTP (LAN) kontekstida crypto.randomUUID yo'q bo'lishi mumkin. */
function createLineId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch {
      // non-secure context (masalan http://192.168.x.x)
    }
  }
  if (typeof c?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPickupLine(): PickupLine {
  return {
    id: createLineId(),
    serviceId: '',
    quantity: '1',
    width: '',
    length: '',
    weight: '',
    unitPrice: '',
  };
}

/** Mavjud buyumlardan tahrir formasi uchun qatorlar. */
export function pickupLinesFromItems(
  // Postgres `numeric` ustunlari JSON'da SATR bo'lib keladi (`"2.50"`), shuning
  // uchun bu yerda raqam ham, satr ham qabul qilinadi — `String(...)` ikkalasini
  // ham bir xil qayta ishlaydi.
  items: Array<{
    id?: string;
    serviceId?: string | null;
    quantity?: number | string | null;
    width?: number | string | null;
    length?: number | string | null;
    area?: number | string | null;
    unitPrice?: number | string | null;
  }>,
): PickupLine[] {
  if (!items.length) return [createPickupLine()];
  return items.map((item) => ({
    id: createLineId(),
    itemId: item.id,
    serviceId: item.serviceId ?? '',
    quantity: String(item.quantity ?? 1),
    width: item.width != null ? String(item.width) : '',
    length: item.length != null ? String(item.length) : '',
    // Eni-bo'yi yo'q buyumning `area`si — vazn. Yuborilmasa tahrir uni o'chirardi.
    weight: item.area != null && item.width == null ? String(Number(item.area)) : '',
    unitPrice: item.unitPrice != null ? String(item.unitPrice) : '',
  }));
}

export function buildPickupPayload(lines: PickupLine[]) {
  return lines
    .filter((l) => l.serviceId)
    .map((l) => ({
      serviceId: l.serviceId,
      quantity: Number(l.quantity) || 1,
      width: l.width ? Number(l.width) : undefined,
      length: l.length ? Number(l.length) : undefined,
      weight: Number(l.weight) > 0 ? Number(l.weight) : undefined,
      unitPrice:
        l.unitPrice !== '' && Number.isFinite(Number(l.unitPrice))
          ? Number(l.unitPrice)
          : undefined,
    }));
}

/**
 * Qoralama tahriri (haydovchi va sex qabuli): qatorlar `itemId` bilan ketadi,
 * shunda server mavjud buyumni o'chirib qayta yozmaydi va yopishtirilgan
 * yorliq tirik qoladi. Umumiy `buildPickupPayload`ga qo'shilmadi: buyum
 * QO'SHADIGAN endpointlarda `itemId` ma'nosiz.
 */
export function buildPickupPayloadKeepingItems(lines: PickupLine[]) {
  const sent = lines.filter((l) => l.serviceId);
  // Narx yuborilmaydi: qoralamada narxni hech kim yozmaydi, qatordagi narx —
  // buyumning ESKI muzlatilgan narxi (`pickupLinesFromItems`). Yuborilsa
  // server uni qo'lda yozilgan deb olardi va qo'shimcha ish yoki xizmat
  // o'zgarganda narx eskisicha qolardi (2026-12-10, sinovda topildi).
  return buildPickupPayload(sent).map(({ unitPrice: _stale, ...payload }, i) => ({
    ...payload,
    itemId: sent[i]!.itemId,
    ...(sent[i]!.addons ? { addons: sent[i]!.addons } : {}),
  }));
}

/** Saqlansa yorlig'i bekor bo'ladigan buyumlar: o'chirilgan yoki xizmati almashgan. */
export function voidedLabelItemIds(
  lines: PickupLine[],
  items: Array<{ id: string; serviceId?: string | null }>,
  printedIds: Set<string>,
): string[] {
  const kept = new Map(
    lines.filter((l) => l.itemId && l.serviceId).map((l) => [l.itemId!, l.serviceId]),
  );
  return items
    .filter((item) => printedIds.has(item.id))
    .filter((item) => kept.get(item.id) !== item.serviceId)
    .map((item) => item.id);
}
