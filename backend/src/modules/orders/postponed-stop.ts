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
 * Yangi borish boshlandi — oldingi yetib kelish belgisi unga o'tmasin: qator
 * buyurtma × bosqichga bitta, shuning uchun karta darrov «Mijoz oldida» der,
 * «Yetib keldim» esa mijozga xabar yubormasdi. YO'LGA CHIQISHDA tozalanadi,
 * vaqt surilganda yoki «Bajarilmadi»da emas: ungacha u haydovchi haqiqatan
 * borganining dalili. Oldingi tashrif jurnalda (`DRIVER_ARRIVED`) qoladi.
 */
export async function forgetPreviousVisit(
  manager: EntityManager,
  companyId: string,
  orderId: string,
  leg: VisitLeg,
): Promise<void> {
  await manager.delete(OrderVisit, { companyId, orderId, leg });
}
