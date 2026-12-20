import { OrderFulfillmentMode, OrderLifecycleStatus } from '../enums';
import {
  isWorkshopLeg,
  workGrant,
  workKey,
  type AddonLeg,
  itemAddonsOf,
  type OrderServiceAddon,
  type ServiceAddon,
  type WorkshopLeg,
} from './service-addons.util';
import {
  isWorkshopRole,
  visibleWashLines,
  type WorkshopWorker,
} from './workshop-labor.util';

/**
 * Sexdagi qo'shimcha ish alohida HOLAT emas: buyum «Navbatda» yoki «Yuvildi» da
 * turadi, faqat keyingi navbatda ko'rinmaydi. Yangi holat mijoz xabari, bot va
 * mobil ilovaga ham tegardi.
 */
export const WORK_LEG_BY_STATUS: Partial<
  Record<OrderLifecycleStatus, WorkshopLeg>
> = {
  [OrderLifecycleStatus.QUEUED]: 'before_wash',
  [OrderLifecycleStatus.WASHED]: 'after_wash',
};

export type ItemWork = { id: string; name: string; leg: AddonLeg; pay: number };

/** Boshlangan yoki tugagan ish (`order_item_works`). */
export type WorkRow = {
  addonId: string;
  name: string;
  leg: string;
  doneAt: Date | null;
};

/** Buyumga tegishli hamma ish, katalogdagi tartibda. Mijoz tanlagani katalogdan o'chsa ham qoladi. */
export function requiredWorks(
  serviceId: string,
  catalog: ServiceAddon[] | null | undefined,
  order: {
    fulfillmentMode?: OrderFulfillmentMode | null;
    serviceAddons?: OrderServiceAddon[] | null;
  },
  /** Buyumning o'z qo'shimchalari (`order_items.addons`); NULL — kelishuvdan. */
  itemAddons?: OrderServiceAddon[] | null,
): ItemWork[] {
  if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) return [];
  const picked = itemAddonsOf(
    { serviceId, addons: itemAddons },
    order.serviceAddons,
  );
  const fromCatalog = (catalog ?? []).filter(
    (a) => a.always || picked.some((p) => p.addonId === a.id),
  );
  return [
    ...fromCatalog.map((a) => ({
      id: a.id,
      name: a.name,
      leg: a.leg,
      pay: a.pay ?? 0,
    })),
    ...picked
      .filter((p) => !fromCatalog.some((a) => a.id === p.addonId))
      .map((p) => ({ id: p.addonId, name: p.name, leg: p.leg, pay: 0 })),
  ];
}

/**
 * Hozir bajariladigan ish — bittadan, tartib bilan. Boshlangani birinchi:
 * rahbar uni katalogdan o'chirsa ham buyum kimningdir qo'lida turibdi.
 */
export function nextWork(
  status: OrderLifecycleStatus,
  required: ItemWork[],
  rows: WorkRow[],
): ItemWork | null {
  const leg = WORK_LEG_BY_STATUS[status];
  if (!leg) return null;
  const open = rows.find((r) => r.leg === leg && !r.doneAt);
  if (open) {
    return (
      required.find((w) => w.id === open.addonId) ?? {
        id: open.addonId,
        name: open.name,
        leg,
        pay: 0,
      }
    );
  }
  return (
    required.find(
      (w) => w.leg === leg && !rows.some((r) => r.addonId === w.id && r.doneAt),
    ) ?? null
  );
}

/** Shu bosqichdagi biror ish boshlangan (tugagan ham): buyum qo'lga olingan. */
export const workBegunSql = (leg: WorkshopLeg, item = 'item'): string =>
  `EXISTS (SELECT 1 FROM order_item_works iw_g
      WHERE iw_g.order_item_id = ${item}.id AND iw_g.leg = '${leg}')`;

/** Xuddi shu qoida navbat so'rovi uchun: buyum shu bosqichda ishni kutyapti. */
export function pendingWorkSql(leg: WorkshopLeg, item = 'item'): string {
  const array = (col: string) =>
    `jsonb_array_elements(CASE WHEN jsonb_typeof(${col}) = 'array' THEN ${col} ELSE '[]'::jsonb END)`;
  return `(EXISTS (SELECT 1 FROM order_item_works iw_o
      WHERE iw_o.order_item_id = ${item}.id AND iw_o.leg = '${leg}' AND iw_o.done_at IS NULL)
    OR EXISTS (SELECT 1 FROM (
        SELECT iw_a->>'id' AS addon_id FROM services iw_s, ${array('iw_s.addons')} iw_a
         WHERE iw_s.id = ${item}.service_id AND iw_a->>'leg' = '${leg}' AND iw_a->>'always' = 'true'
        UNION ALL
        -- Buyumning o'z ishlari (itemAddonsOf): NULL bo'lsa — kelishuvdan.
        SELECT iw_c->>'addonId' FROM ${array(`${item}.addons`)} iw_c
         WHERE ${item}.addons IS NOT NULL AND iw_c->>'leg' = '${leg}'
        UNION ALL
        SELECT iw_b->>'addonId' FROM orders iw_r, ${array('iw_r.service_addons')} iw_b
         WHERE ${item}.addons IS NULL
           AND iw_r.id = ${item}.order_id AND iw_b->>'leg' = '${leg}'
           AND iw_b->>'serviceId' = ${item}.service_id::text
      ) iw_w WHERE NOT EXISTS (SELECT 1 FROM order_item_works iw_d
        WHERE iw_d.order_item_id = ${item}.id AND iw_d.addon_id::text = iw_w.addon_id
          AND iw_d.done_at IS NOT NULL)))`;
}

/** Rahbar shu buyum turidagi ishga ruxsat bergan. */
export function hasWork(
  worker: WorkshopWorker,
  categoryKey: string,
  name: string,
): boolean {
  return (
    isWorkshopRole(worker.role) &&
    Boolean(worker.workshopWorks?.includes(workGrant(categoryKey, name)))
  );
}

/**
 * Ishni kim qiladi. Hech kimga ruxsat berilmagan bo'lsa — yonidagi bosqichdagilar
 * (yuvishdan oldin — yuvuvchilar, keyin — qadoqlovchilar), o'z bo'limi bo'yicha:
 * aks holda buyum hech kimga ko'rinmay qolib ketardi.
 */
export function workDoers<T extends WorkshopWorker>(
  staff: T[],
  work: { name: string; leg: string },
  item: { categoryKey: string; washLineId: string | null | undefined },
  lineIds: string[],
): T[] {
  const chosen = staff.filter((w) => hasWork(w, item.categoryKey, work.name));
  if (chosen.length) return chosen;
  const side = work.leg === 'before_wash' ? 'wash' : 'pack';
  const lineId =
    item.washLineId && lineIds.includes(item.washLineId)
      ? item.washLineId
      : null;
  return staff.filter((w) => {
    const lines = visibleWashLines(w, side, staff, lineIds);
    return !lines || (lineId ? lines.includes(lineId) : lines.length > 0);
  });
}

/** Haydovchining uydagi ishi uchun haq — donaga. */
export function homeWorkPay(
  leg: 'pickup' | 'delivery',
  items: {
    serviceId: string;
    quantity?: number | null;
    addons?: OrderServiceAddon[] | null;
    service?: { addons?: ServiceAddon[] | null } | null;
  }[],
  order: Parameters<typeof requiredWorks>[2],
): { amount: number; names: string[] } | null {
  let amount = 0;
  const names = new Set<string>();
  for (const item of items) {
    for (const w of requiredWorks(
      item.serviceId,
      item.service?.addons,
      order,
      item.addons,
    )) {
      if (w.leg !== leg || w.pay <= 0) continue;
      amount += w.pay * Math.max(1, item.quantity ?? 1);
      names.add(w.name);
    }
  }
  return amount > 0 ? { amount, names: [...names] } : null;
}

/** Katalogdagi sex ishlari nomi bo'yicha (bir xil nom — bitta ish). */
export function workshopWorks(
  services: { addons?: ServiceAddon[] | null }[],
): { key: string; name: string; leg: WorkshopLeg }[] {
  const out = new Map<
    string,
    { key: string; name: string; leg: WorkshopLeg }
  >();
  for (const a of services.flatMap((s) => s.addons ?? [])) {
    const key = workKey(a.name);
    if (isWorkshopLeg(a.leg) && !out.has(key)) {
      out.set(key, { key, name: a.name, leg: a.leg });
    }
  }
  return [...out.values()];
}
