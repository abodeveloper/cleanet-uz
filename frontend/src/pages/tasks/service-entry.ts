/**
 * Haydovchining «Xizmat qo'shish» oynasi va ro'yxati uchun sof mantiq
 * (komponentsiz). Qo'shimcha ish BUYUM bo'yicha: qatorning birinchi `count`
 * ta buyumiga (egasi 2026-12-10: «2 gilamdan bittasini yig'ib, solib bering»).
 * Mockup: `docs/mockups/2026-12-10-qoshimcha-ish-buyumga.jpg`.
 */
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon, ServiceAddon } from '@/modules/services/utils/service-addons';
import { norm } from '@/modules/services/utils/price-grid';
import { createPickupLine, type PickupLine } from './pickup-lines';
import { serviceForPick, type ServiceTile, type TilePick } from './service-tiles';

export type LineAddon = { addonId: string; count: number };

/** Mijoz tanlaydigan ishlar (`always` — doim, narx ichida; tanlanmaydi). */
export const optionalAddons = (service?: OrderFormService | null): ServiceAddon[] =>
  (service?.addons ?? []).filter((a) => !a.always);

/**
 * Mijoz o'zi olib kelsa uyida «Yig'ib olish», o'zi olib ketsa «Ilish / Solib
 * berish» bo'lmaydi: hech kim bormaydi, narxga esa qo'shilib qolardi. Oldin
 * kelishilgan yoki buyumga yozilgan ish qoladi — olib tashlashni odam hal qiladi.
 */
export function withoutHomeWorks(
  services: OrderFormService[],
  order: {
    pickupMode?: string | null;
    deliveryMode?: string | null;
    serviceAddons?: OrderServiceAddon[] | null;
    items?: Array<{ addons?: OrderServiceAddon[] | null }> | null;
  },
): OrderFormService[] {
  const skipped = [
    ...(order.pickupMode === 'customer' ? ['pickup'] : []),
    ...(order.deliveryMode === 'customer' ? ['delivery'] : []),
  ];
  if (!skipped.length) return services;
  const agreed = new Set(
    [...(order.serviceAddons ?? []), ...(order.items ?? []).flatMap((i) => i.addons ?? [])].map((a) => a.addonId),
  );
  return services.map((s) => ({
    ...s,
    addons: s.addons?.filter((a) => a.always || !skipped.includes(a.leg) || agreed.has(a.id)),
  }));
}

export const alwaysAddons = (service?: OrderFormService | null): ServiceAddon[] =>
  (service?.addons ?? []).filter((a) => a.always);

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

/**
 * Kelishuv ANIQ turga yoziladi («Gilam (Oddiy)»), eshikda esa gilam «Jun» chiqishi
 * mumkin: ish belgilanmaydi, narx katalogdan olinadi. O'zi ko'chirilmaydi — pul
 * masalasi, mijoz shu turni boshqacha kelishgan bo'lishi mumkin; faqat AYTILADI
 * (2026-12-25). `null` — aytadigan narsa yo'q.
 */
export function agreementGap(
  service: OrderFormService,
  services: OrderFormService[],
  agreement: OrderServiceAddon[] | null | undefined,
  overrides?: { serviceId: string; unitPrice: string }[] | null,
): { works: { name: string; from: OrderFormService }[]; price: { value: number; from: OrderFormService } | null } | null {
  const item = norm(service.itemName?.trim() || service.name);
  const siblings = services.filter(
    (s) => s.id !== service.id && norm(s.itemName?.trim() || s.name) === item,
  );
  const mine = agreedWorkIds(service, agreement);
  const works = optionalAddons(service).flatMap((a) => {
    if (mine.includes(a.id)) return [];
    const row = agreement?.find(
      (x) => !x.usual && norm(x.name) === norm(a.name) && siblings.some((s) => s.id === x.serviceId),
    );
    return row ? [{ name: a.name, from: siblings.find((s) => s.id === row.serviceId)! }] : [];
  });
  const priced = overrides?.some((o) => o.serviceId === service.id)
    ? undefined
    : siblings.find((s) => overrides?.some((o) => o.serviceId === s.id));
  const price = priced ? { value: washUnitPrice(priced, agreement, overrides), from: priced } : null;
  return works.length || price ? { works, price } : null;
}

/** Kartada ✓ bilan: shu buyumga qilinadigan hamma ish («doim» ham). */
export function itemWorkNames(
  item: { serviceId?: string; addons?: OrderServiceAddon[] | null },
  service: OrderFormService | undefined,
  agreement: OrderServiceAddon[] | null | undefined,
): string[] {
  const always = alwaysAddons(service);
  const picked = item.addons ?? (agreement ?? []).filter((a) => a.serviceId === item.serviceId);
  return [
    ...always.map((a) => a.name),
    ...picked.filter((a) => !always.some((x) => x.id === a.addonId)).map((a) => a.name),
  ];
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
    .filter((a) => a.serviceId === service.id && a.per !== 'piece')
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

/**
 * Operator bilan kelishilgani. `null` — qo'shimcha ish umuman so'ralmagan
 * (`addonsAgreed`): ro'yxatdagi «har doim» qatorlari kelishuv emas.
 */
export const agreementOf = (order: {
  serviceAddons?: OrderServiceAddon[] | null;
  addonsAgreed?: boolean;
}): OrderServiceAddon[] | null =>
  order.addonsAgreed === false ? null : (order.serviceAddons ?? null);

/**
 * Tegilmagan buyumning boshlang'ich belgilari — kelishuvdan; so'ralmagan
 * bo'lsa «odatda» ishlari. Operator olib tashlagani qaytadan belgilanmaydi.
 */
export const agreedWorkIds = (
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
): string[] =>
  optionalAddons(service)
    .filter((a) =>
      agreement ? agreement.some((x) => x.serviceId === service.id && x.addonId === a.id) : a.usual,
    )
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

export type EntryCostRow = {
  /** `null` — yuvishning o'zi. */
  work: string | null;
  measure: number;
  price: number;
  amount: number;
  /** Narx donasiga — `measure` buyumlar soni. */
  per?: 'piece';
};

/**
 * Oynadagi hisob-kitob: yuvish va har ish alohida qatorda (egasi 2026-12-10:
 * «narx nega bunday — hech qayerda yo'q»). O'lchami (vazni) yozilmagan buyum
 * hisobga kirmaydi, `pending` da sanaladi. Ishi bir xil buyumlarda birlik narxi
 * (`unitPrice`) aytiladi, har xil bo'lsa — `null`.
 */
export function entryCost(
  units: EntryUnit[],
  service: OrderFormService,
  agreement: OrderServiceAddon[] | null | undefined,
  overrides?: { serviceId: string; unitPrice: string }[] | null,
): { rows: EntryCostRow[]; total: number; pending: number; unitPrice: number | null; piecePrice: number } {
  const wash = washUnitPrice(service, agreement, overrides);
  const optional = optionalAddons(service);
  const agreed = agreedWorkIds(service, agreement);
  const measured = units.map((u) => ({
    works: optional.filter((a) => (u.works ?? agreed).includes(a.id)),
    measure:
      service.unitType === 'sq_meter'
        ? Number(u.width) * Number(u.length)
        : service.unitType === 'kg'
          ? Number(u.weight)
          : 1,
  }));
  const ready = measured.filter((u) => u.measure > 0);
  const row = (work: string | null, price: number, of: typeof ready): EntryCostRow => {
    const measure = Math.round(of.reduce((s, u) => s + u.measure, 0) * 100) / 100;
    return { work, price, measure, amount: measure * price };
  };
  const rows = ready.length
    ? [
        row(null, wash, ready),
        ...optional
          .map((a) => {
            const of = ready.filter((u) => u.works.includes(a));
            return a.per === 'piece'
              ? { work: a.name, price: a.price, measure: of.length, amount: of.length * a.price, per: a.per }
              : row(a.name, a.price, of);
          })
          .filter((r) => r.amount > 0),
      ]
    : [];
  const unitWork = (a: ServiceAddon) => a.per !== 'piece';
  const prices = measured.map((u) => wash + u.works.filter(unitWork).reduce((s, a) => s + a.price, 0));
  const pieces = measured.map((u) => u.works.filter((a) => !unitWork(a)).reduce((s, a) => s + a.price, 0));
  return {
    rows,
    total: rows.reduce((s, r) => s + r.amount, 0),
    pending: units.length - ready.length,
    unitPrice:
      prices.every((p) => p === prices[0]) && pieces.every((p) => p === pieces[0]) ? (prices[0] ?? null) : null,
    // Donasiga ish birlik narxida yo'q — o'lchanmagan buyumda yonida aytiladi.
    piecePrice: pieces[0] ?? 0,
  };
}

/**
 * Tur/o'lcham tugmasidagi narx — shu tugma bosilsa chiqadigan yuvish narxi
 * (ikkinchi tanlov joyida qoladi). Faqat ANIQ bo'lsa: ikkinchi tanlov hali
 * yo'q yoki bunday juftlik yo'q — `null` (egasi, 2026-12-12). Rad etilgan:
 * «70 000 dan» — tanlanmagan tugmalar raqamga to'lib, «dan — nimadan?» edi.
 */
export function pickPrice(
  tile: ServiceTile,
  pick: TilePick,
  axis: keyof TilePick,
  value: string,
  agreement: OrderServiceAddon[] | null | undefined,
  overrides?: { serviceId: string; unitPrice: string }[] | null,
): number | null {
  const service = serviceForPick(tile, { ...pick, [axis]: value });
  return service ? washUnitPrice(service, agreement, overrides) : null;
}
