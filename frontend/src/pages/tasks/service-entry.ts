/**
 * Haydovchining «Xizmat qo'shish» oynasi va ro'yxati uchun sof mantiq
 * (komponentsiz). Qo'shimcha ish BUYUM bo'yicha: qatorning birinchi `count`
 * ta buyumiga (egasi 2026-12-10: «2 gilamdan bittasini yig'ib, solib bering»).
 * Mockup: `docs/mockups/2026-12-10-qoshimcha-ish-buyumga.jpg`.
 */
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon, ServiceAddon } from '@/modules/services/utils/service-addons';
import { createPickupLine, type PickupLine } from './pickup-lines';

export type LineAddon = { addonId: string; count: number };

/** Mijoz tanlaydigan ishlar (`always` — doim, narx ichida; tanlanmaydi). */
export const optionalAddons = (service?: OrderFormService | null): ServiceAddon[] =>
  (service?.addons ?? []).filter((a) => !a.always);

export const alwaysAddons = (service?: OrderFormService | null): ServiceAddon[] =>
  (service?.addons ?? []).filter((a) => a.always);

/** Yangi qator: operator kelishgan ish hamma buyumga belgilangan bo'lib chiqadi. */
export function agreedLineAddons(
  service: OrderFormService,
  quantity: number,
  agreement: OrderServiceAddon[] | null | undefined,
): LineAddon[] {
  return optionalAddons(service).map((a) => ({
    addonId: a.id,
    count: (agreement ?? []).some((x) => x.serviceId === service.id && x.addonId === a.id)
      ? quantity
      : 0,
  }));
}

/** Saqlangan buyum (bitta) — o'z ishlari yoki kelishuvdan. */
export function itemLineAddons(
  item: { serviceId?: string; addons?: OrderServiceAddon[] | null },
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
): LineAddon[] {
  const picked =
    item.addons ?? (agreement ?? []).filter((a) => a.serviceId === item.serviceId);
  return optionalAddons(service).map((a) => ({
    addonId: a.id,
    count: picked.some((p) => p.addonId === a.id) ? 1 : 0,
  }));
}

/** Ro'yxat qatori uchun: kimga nima. `partial` — «1 tasiga: …». */
export function lineAddonGroups(
  line: Pick<PickupLine, 'addons' | 'quantity'>,
  service: OrderFormService | undefined,
  agreement: OrderServiceAddon[] | null | undefined,
): { all: string[]; partial: { count: number; names: string[] }[] } {
  const quantity = Math.max(1, Number(line.quantity) || 1);
  const addons =
    line.addons ?? (service ? agreedLineAddons(service, quantity, agreement) : []);
  const name = (id: string) => optionalAddons(service).find((a) => a.id === id)?.name;
  const all = [
    ...alwaysAddons(service).map((a) => a.name),
    ...addons.filter((a) => a.count >= quantity).flatMap((a) => name(a.addonId) ?? []),
  ];
  const byCount = new Map<number, string[]>();
  for (const a of addons) {
    if (a.count <= 0 || a.count >= quantity) continue;
    const n = name(a.addonId);
    if (n) byCount.set(a.count, [...(byCount.get(a.count) ?? []), n]);
  }
  return {
    all,
    partial: [...byCount].sort(([x], [y]) => x - y).map(([count, names]) => ({ count, names })),
  };
}

/**
 * Haydovchi uyda bajaradigan ishlar BUYUM bo'yicha: «Solib berish — 2‑1».
 * Yetkazuvchi qaysi gilamni solib berishni shundan biladi.
 */
export function itemWorksForLeg(
  items: Array<{ shortId: string; serviceId?: string; addons?: OrderServiceAddon[] | null; itemStatus?: string }>,
  services: OrderFormService[],
  agreement: OrderServiceAddon[] | null | undefined,
  leg: 'pickup' | 'delivery',
): { name: string; shortIds: string[] }[] {
  const out = new Map<string, string[]>();
  for (const item of items) {
    const service = services.find((s) => s.id === item.serviceId);
    const picked =
      item.addons ?? (agreement ?? []).filter((a) => a.serviceId === item.serviceId);
    const names = [
      ...alwaysAddons(service).filter((a) => a.leg === leg).map((a) => a.name),
      ...picked
        .filter((a) => a.leg === leg && !alwaysAddons(service).some((x) => x.id === a.addonId))
        .map((a) => a.name),
    ];
    for (const n of names) out.set(n, [...(out.get(n) ?? []), item.shortId]);
  }
  return [...out].map(([name, shortIds]) => ({ name, shortIds }));
}

/**
 * Ro'yxat qatorining taxminiy summasi — mijoz eshik oldida «qancha?» deydi.
 * Narx: kelishilgan (ishsiz qismi) yoki katalog + har buyumning o'z ishi.
 * `measure` — o'lchami kiritilmagan m² yoki vazni kiritilmagan kg: summa
 * o'rniga birlik narxi (`unitPrice`) — egasi «vazni sexda» degan yozuvni
 * tushunmagan (2026-12-11). Ishlar buyumlarda har xil bo'lsa birlik narxi yo'q.
 */
export function lineEstimate(
  line: Pick<PickupLine, 'quantity' | 'width' | 'length' | 'weight' | 'addons'>,
  service: OrderFormService | undefined,
  agreement: OrderServiceAddon[] | null | undefined,
  overrides?: { serviceId: string; unitPrice: string }[] | null,
): { amount: number } | { measure: 'sq_meter' | 'kg'; unitPrice: number | null } | null {
  if (!service) return null;
  const measure =
    service.unitType === 'sq_meter'
      ? Number(line.width) * Number(line.length)
      : service.unitType === 'kg'
        ? Number(line.weight)
        : 1;
  const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
  const base = washUnitPrice(service, agreement, overrides);
  const addons = line.addons ?? agreedLineAddons(service, quantity, agreement);
  const price = (id: string) => optionalAddons(service).find((a) => a.id === id)?.price ?? 0;
  const prices = Array.from(
    { length: quantity },
    (_, i) => base + addons.filter((a) => a.count > i).reduce((s, a) => s + price(a.addonId), 0),
  );
  if (service.unitType !== 'piece' && !(measure > 0)) {
    const same = prices.every((p) => p === prices[0]);
    return { measure: service.unitType, unitPrice: same ? prices[0]! : null };
  }
  return { amount: prices.reduce((s, p) => s + p * measure, 0) };
}

/** Yuvishning o'zi, ishlarsiz: kelishilgan narx (kelishuv ishi ayrilgan) yoki katalog. */
export function washUnitPrice(
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
  overrides?: { serviceId: string; unitPrice: string }[] | null,
): number {
  const override = overrides?.find((o) => o.serviceId === service.id)?.unitPrice;
  if (!override) return Number(service.pricePerUnit);
  // Kelishilgan narxga kelishuv ishi qo'shilgan bo'ladi — buyum ishi bilan almashadi.
  const agreedWork = (agreement ?? [])
    .filter((a) => a.serviceId === service.id)
    .reduce((s, a) => s + (Number(a.price) || 0), 0);
  return Number(override) - agreedWork;
}

/**
 * Oynadagi bitta buyum (egasi 2026-12-10: «yig'ib olish aynan qaysi gilamda,
 * o'lchami boshqacha gilamlar?»). `works` — tanlangan ish id'lari; `undefined`
 * — hali tegilmagan, kelishuvdan olinadi.
 */
export type EntryUnit = { width: string; length: string; weight: string; works?: string[] };

export const emptyUnit = (): EntryUnit => ({ width: '', length: '', weight: '' });

/** Qator → buyumlar: ish qatorning birinchi `count` tasiga. */
export function unitsFromLine(
  line: Pick<PickupLine, 'quantity' | 'width' | 'length' | 'weight' | 'addons'>,
): EntryUnit[] {
  const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
  return Array.from({ length: quantity }, (_, i) => ({
    width: line.width,
    length: line.length,
    weight: line.weight,
    works: line.addons?.filter((a) => a.count > i).map((a) => a.addonId),
  }));
}

/** Kelishuvdagi ishlar — tegilmagan buyumning boshlang'ich belgilari. */
export const agreedWorkIds = (
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
): string[] =>
  optionalAddons(service)
    .filter((a) => (agreement ?? []).some((x) => x.serviceId === service.id && x.addonId === a.id))
    .map((a) => a.id);

/**
 * Buyumlar → qatorlar. Bir xil buyumlar (o'lchami va ishi bir) bitta qatorga
 * qo'shiladi, aks holda ro'yxat 10 ta bir xil qatorga to'lardi. Saqlangan
 * buyum (`itemId`) o'z qatorida qoladi — uning QR yorlig'i bor.
 */
export function linesFromUnits(
  units: EntryUnit[],
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
  initial?: PickupLine | null,
): PickupLine[] {
  const optional = optionalAddons(service);
  const sqm = service.unitType === 'sq_meter';
  const lines: PickupLine[] = [];
  const keys: string[] = [];
  units.forEach((u, i) => {
    const works = u.works ?? agreedWorkIds(service, agreement);
    const width = sqm ? u.width : '';
    const length = sqm ? u.length : '';
    const weight = service.unitType === 'kg' ? u.weight : '';
    const key = `${width}|${length}|${weight}|${optional.filter((a) => works.includes(a.id)).map((a) => a.id).join(',')}`;
    const itemId = i === 0 ? initial?.itemId : undefined;
    const at = itemId ? -1 : keys.findIndex((k, j) => k === key && !lines[j]!.itemId);
    if (at >= 0) {
      const line = lines[at]!;
      line.quantity = String(Number(line.quantity) + 1);
      line.addons = line.addons?.map((a) => ({ ...a, count: a.count ? a.count + 1 : 0 }));
      return;
    }
    const base = lines.length === 0 && initial ? initial : createPickupLine();
    lines.push({
      ...base,
      itemId,
      serviceId: service.id,
      quantity: '1',
      width,
      length,
      weight,
      // Ishsiz xizmat — kelishuvga ergashadi (server `lineAddons`).
      addons: optional.length
        ? optional.map((a) => ({ addonId: a.id, count: works.includes(a.id) ? 1 : 0 }))
        : undefined,
    });
    keys.push(key);
  });
  return lines;
}
