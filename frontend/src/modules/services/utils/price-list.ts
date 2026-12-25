import type { OrderFormService } from '@/modules/orders/types/order.types';
import { catalogUnitPrice } from './fulfillment-scope';
import { expressUnitPrice } from './express-price';
import type { AddonLeg } from './service-addons';

export type WorkPrice = { name: string; price: number; perPiece: boolean; only: string[] };

/** Bitta tur narxi: standart (yoki joyida) va tezkori; tezkori kiritilmagan bo'lsa `null`. */
export const unitPrices = (service: OrderFormService, onSite: boolean) => ({
  price: Number(catalogUnitPrice(service, { fulfillmentMode: onSite ? 'on_site' : 'workshop', orderType: 'standard' })),
  express: onSite ? null : expressUnitPrice(service),
});

/**
 * Mijoz so'rasa qo'shiladigan ishlar, buyumning hamma turi bo'yicha bitta
 * ro'yxat. Narxi hamma turda bir xil bo'lsa `only` bo'sh; aks holda qaysi
 * turga tegishli ekani aytiladi. `skip` — hech kim bormaydigan uydagi ish.
 */
export function workPrices(
  services: OrderFormService[],
  label: (s: OrderFormService) => string,
  skip: AddonLeg[] = [],
): WorkPrice[] {
  const out = new Map<string, WorkPrice>();
  for (const s of services) {
    for (const a of s.addons ?? []) {
      if (a.always || skip.includes(a.leg)) continue;
      const perPiece = a.per === 'piece' && s.unitType !== 'piece';
      const key = `${a.name}|${a.price}|${perPiece}`;
      const row = out.get(key) ?? { name: a.name, price: a.price, perPiece, only: [] };
      row.only.push(label(s));
      out.set(key, row);
    }
  }
  return [...out.values()].map((r) => ({ ...r, only: r.only.length === services.length ? [] : r.only }));
}
