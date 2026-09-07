/** Olib kelingan buyum qatorlari — tur, yaratish va payload (komponentsiz). */

export type PickupLine = {
  id: string;
  serviceId: string;
  quantity: string;
  width: string;
  length: string;
  unitPrice: string;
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
    unitPrice: '',
  };
}

/** Mavjud buyumlardan tahrir formasi uchun qatorlar. */
export function pickupLinesFromItems(
  // Postgres `numeric` ustunlari JSON'da SATR bo'lib keladi (`"2.50"`), shuning
  // uchun bu yerda raqam ham, satr ham qabul qilinadi — `String(...)` ikkalasini
  // ham bir xil qayta ishlaydi.
  items: Array<{
    serviceId?: string | null;
    quantity?: number | string | null;
    width?: number | string | null;
    length?: number | string | null;
    unitPrice?: number | string | null;
  }>,
): PickupLine[] {
  if (!items.length) return [createPickupLine()];
  return items.map((item) => ({
    id: createLineId(),
    serviceId: item.serviceId ?? '',
    quantity: String(item.quantity ?? 1),
    width: item.width != null ? String(item.width) : '',
    length: item.length != null ? String(item.length) : '',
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
      unitPrice:
        l.unitPrice !== '' && Number.isFinite(Number(l.unitPrice))
          ? Number(l.unitPrice)
          : undefined,
    }));
}
