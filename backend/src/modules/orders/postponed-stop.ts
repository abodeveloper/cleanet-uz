import type { EntityManager } from 'typeorm';
import {
  leavesTodayRoute,
  type TimeWindow,
} from '../../common/utils/time-window.util';
import { OrderVisit } from '../../entities/order-visit.entity';
import type { VisitLeg } from '../driver-tracking/order-visit-rules';

/** Shundan keyinga surilsa haydovchi hozir bu mijozga ketmayotgan bo'ladi. */
export const POSTPONED_STOP_MINUTES = 60;

/**
 * Yo'ldagi haydovchi mijoz bilan yangi vaqt kelishdi — hozirgi manzil
 * bo'shaydimi. Ilgari buyurtma ertaga surilgandan keyin ham «Yo'lda» qolar va
 * «bir vaqtda bitta mijoz» qoidasi haydovchini keyingi mijozga chiqarmasdi.
 *
 * Yaqin vaqtga (bir soat ichida) surilsa holat o'zgarmaydi: haydovchi shu
 * tomonga ketyapti, unga «Yo'ldaman» ni qayta bosdirish ortiqcha.
 */
export function leavesCurrentStop(
  w: TimeWindow,
  now: Date = new Date(),
): boolean {
  if (leavesTodayRoute(w, now)) return true;
  return (
    w.at != null &&
    w.at.getTime() - now.getTime() > POSTPONED_STOP_MINUTES * 60_000
  );
}

/**
 * Bugungi yetib kelish belgisi keyingi borishga o'tmasin: qator buyurtma ×
 * bosqichga bitta, shuning uchun ertaga karta darrov «Mijoz oldida» der,
 * «Yetib keldim» esa mijozga xabar yubormasdi. Bugungi tashrif jurnalda
 * (`DRIVER_ARRIVED`) qoladi.
 */
export async function forgetVisit(
  manager: EntityManager,
  companyId: string,
  orderId: string,
  leg: VisitLeg,
): Promise<void> {
  await manager.delete(OrderVisit, { companyId, orderId, leg });
}
