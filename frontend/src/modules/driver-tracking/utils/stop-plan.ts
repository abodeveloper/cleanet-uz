import type { DriverRoadOrder } from '../types';

/**
 * Haydovchi HOZIR qaysi mijozga ketyapti va keyin qaysilari — dispetcher
 * xaritasi uchun, FAKTDAN (taxmin yo'q).
 *
 * Haydovchida bir vaqtda BITTA faol manzil bo'ladi (server qoidasi —
 * `assertNoOtherActiveStop`): olib ketishda «Yo'lda», yetkazishda yo'lga
 * chiqilgan. Shu buyurtma — `current`. `atCustomer` — u yerga yetib keldi
 * (tugma yoki joydan). `next` — hali BORILADIGAN mijozlar: mashinadagi
 * yetkazishlar reys tartibida (haydovchi tuzgan / «Optimal tartib»).
 * `carrying` — mijozdan allaqachon OLINGAN, sexga olib borilayotgan gilam:
 * u keyingi manzil EMAS (ish o'sha mijozda tugagan) va xaritada mijoz
 * nuqtasi bo'lib chizilmaydi. Ilgari ular «Keyin: #1» bo'lib chiqardi.
 *
 * Qoida kiritilishidan oldin bir nechta «Yo'lda» qolgan bo'lishi mumkin —
 * u holda tizim tanlamaydi: `current` bo'sh, `ambiguous` rost va hammasi
 * avvalgidek teng ko'rsatiladi.
 */
export interface DriverStopPlan {
  current: DriverRoadOrder | null;
  atCustomer: boolean;
  next: DriverRoadOrder[];
  carrying: DriverRoadOrder[];
  ambiguous: boolean;
}

/** Mijozdan olingan, sexga olib borilayotgan — mijozga boshqa borilmaydi. */
export function isCarriedToWorkshop(o: DriverRoadOrder): boolean {
  return o.phase === 'pickup' && o.stage !== 'en_route';
}

const RANK_LAST = 1_000_000;

export function driverStopPlan(orders: DriverRoadOrder[]): DriverStopPlan {
  const carrying = orders.filter(isCarriedToWorkshop);
  const toVisit = orders.filter((o) => !isCarriedToWorkshop(o));
  const active = toVisit.filter((o) => o.stage === 'en_route');
  if (active.length > 1) {
    return {
      current: null,
      atCustomer: false,
      next: toVisit,
      carrying,
      ambiguous: true,
    };
  }
  const current = active[0] ?? null;
  const next = toVisit
    .filter((o) => o !== current)
    .sort(
      (a, b) =>
        (a.deliveryStopRank ?? RANK_LAST) - (b.deliveryStopRank ?? RANK_LAST) ||
        a.orderNumber - b.orderNumber,
    );
  return {
    current,
    atCustomer: Boolean(current?.arrivedAt),
    next,
    carrying,
    ambiguous: false,
  };
}
