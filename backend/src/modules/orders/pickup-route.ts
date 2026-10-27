/**
 * Olib kelish reysi tartibi — sof qoida.
 *
 * Haydovchi «Menda»dagi (biriktirilgan, hali yo'lga chiqmagan) olib
 * kelishlarni qaysi tartibda aylanishini tanlaydi yoki «Optimal tartib»
 * bilan oladi. `pickup_stop_rank`: 1 = birinchi; NULL = tartiblanmagan.
 *
 * Tartib ro'yxat so'rovi (`order-query.service.ts`, `pickupStage ===
 * 'assigned'`) bilan BIR XIL: rank → navbat (shoshilinch → tezkor →
 * standart) → kelishilgan vaqt → yaratilgan. Aks holda «yuqoriga» tugmasi
 * ekranda ko'rinmagan qo'shnisi bilan almashardi.
 */
import { queueRank, type QueueRankInput } from '../../common/utils/order-queue-rank.util';
import { effectiveDeliveryStopRank } from './delivery-route';

export interface PickupStopRow extends QueueRankInput {
  id: string;
  pickupStopRank: number | null;
  pickupScheduledAt: Date | null;
  createdAt: Date;
}

const time = (d: Date | null) => (d ? new Date(d).getTime() : Number.POSITIVE_INFINITY);

export function sortPickupStops<T extends PickupStopRow>(rows: T[]): T[] {
  return rows.slice().sort(
    (a, b) =>
      effectiveDeliveryStopRank(a.pickupStopRank) -
        effectiveDeliveryStopRank(b.pickupStopRank) ||
      queueRank(a) - queueRank(b) ||
      time(a.pickupScheduledAt) - time(b.pickupScheduledAt) ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}
