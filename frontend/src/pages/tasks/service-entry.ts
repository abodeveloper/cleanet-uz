/**
 * Haydovchining «Xizmat qo'shish» oynasi va ro'yxati uchun sof mantiq
 * (komponentsiz). Qo'shimcha ish BUYUM bo'yicha: qatorning birinchi `count`
 * ta buyumiga (egasi 2026-12-10: «2 gilamdan bittasini yig'ib, solib bering»).
 * Mockup: `docs/mockups/2026-12-10-qoshimcha-ish-buyumga.jpg`.
 */
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon, ServiceAddon } from '@/modules/services/utils/service-addons';
import type { PickupLine } from './pickup-lines';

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

/**
 * Miqdor o'zgarsa: «Hammasi» bo'lgani hammasiga qoladi, qolgani miqdordan
 * oshmaydi.
 */
export function resizeLineAddons(addons: LineAddon[], from: number, to: number): LineAddon[] {
  return addons.map((a) => ({
    ...a,
    count: a.count >= from ? to : Math.min(a.count, to),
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
