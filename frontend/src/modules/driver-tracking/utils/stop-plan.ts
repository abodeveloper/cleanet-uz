import type { DriverRoadOrder } from '../types';

/**
 * Haydovchi HOZIR qaysi mijozga ketyapti va keyin qaysilari — dispetcher
 * xaritasi uchun, FAKTDAN (taxmin yo'q).
 *
 * Haydovchida bir vaqtda BITTA faol manzil bo'ladi (server qoidasi —
 * `assertNoOtherActiveStop`): olib ketishda «Yo'lda», yetkazishda yo'lga
 * chiqilgan. Shu buyurtma — `current`. `atCustomer` — u yerga yetib keldi
 * (tugma yoki joydan). `next` — mashinadagi qolganlari: avval yetkazishlar
 * reys tartibida (haydovchi tuzgan / «Optimal tartib»), keyin olib ketilgan
 * va sexga olib borilayotganlar.
 *
 * Qoida kiritilishidan oldin bir nechta «Yo'lda» qolgan bo'lishi mumkin —
 * u holda tizim tanlamaydi: `current` bo'sh, `ambiguous` rost va hammasi
 * avvalgidek teng ko'rsatiladi.
 */
export interface DriverStopPlan {
  current: DriverRoadOrder | null;
  atCustomer: boolean;
  next: DriverRoadOrder[];
  ambiguous: boolean;
}

const RANK_LAST = 1_000_000;

export function driverStopPlan(orders: DriverRoadOrder[]): DriverStopPlan {
  const active = orders.filter((o) => o.stage === 'en_route');
  if (active.length > 1) {
    return { current: null, atCustomer: false, next: orders, ambiguous: true };
  }
  const current = active[0] ?? null;
  const rest = orders.filter((o) => o !== current);
  const next = [
    ...rest
      .filter((o) => o.phase === 'delivery')
      .sort(
        (a, b) =>
          (a.deliveryStopRank ?? RANK_LAST) - (b.deliveryStopRank ?? RANK_LAST) ||
          a.orderNumber - b.orderNumber,
      ),
    ...rest.filter((o) => o.phase === 'pickup'),
  ];
  return {
    current,
    atCustomer: Boolean(current?.arrivedAt),
    next,
    ambiguous: false,
  };
}
