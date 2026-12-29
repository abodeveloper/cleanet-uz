import { IsNull, Not, type FindOptionsWhere } from 'typeorm';
import type { Order } from '../../entities/order.entity';

/**
 * Olib kelish KIMNIKI: haq, oy natijasi va reyting. Gilam yo'lda boshqa
 * haydovchiga o'tgan bo'lsa ham ish mijozdan olganniki (egasi, 2026-12-29);
 * `driver_id` esa gilam hozir kimning mashinasida ekanini aytadi.
 */
export function pickupPayeeId(
  o: Pick<Order, 'driverId' | 'pickupCollectorId'>,
): string | null {
  return o.pickupCollectorId ?? o.driverId;
}

/** So'rovda buyurtma taxallusi `o`. TypeORM xossa nomini ustunga o'giradi. */
export const PICKUP_PAYEE_SQL = 'COALESCE(o.pickupCollectorId, o.driverId)';

/** `find` sharti: shu xodimning olib kelishlari; `null` — hammaniki. */
export function pickupPaidTo(
  workerId: string | null,
  where: FindOptionsWhere<Order>,
): FindOptionsWhere<Order>[] {
  if (!workerId) return [{ ...where, driverId: Not(IsNull()) }];
  return [
    { ...where, pickupCollectorId: workerId },
    { ...where, pickupCollectorId: IsNull(), driverId: workerId },
  ];
}
