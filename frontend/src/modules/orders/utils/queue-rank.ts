/**
 * NAVBAT TARTIBI — web va mobil uchun yagona manba
 * (backenddagi `common/utils/order-queue-rank.util.ts` bilan bir xil).
 *
 * Qoida: **shoshilinch doim birinchi** — muddatdan ham oldin. Xodimga
 * tushuntirish oson: qizil doim tepada.
 */
export type OrderTypeCode = 'standard' | 'express';

export type QueueRankInput = {
  isUrgent?: boolean | null;
  orderType?: string | null;
};

/** Kichik raqam = yuqori o'rin. */
export function queueRank(order: QueueRankInput): number {
  if (order.isUrgent) return 0;
  if (order.orderType === 'express') return 1;
  return 2;
}

/** Buyurtma odatiy navbatdan tashqarida — kartada ajratib ko'rsatiladi. */
export function isElevatedOrder(order: QueueRankInput): boolean {
  return queueRank(order) < 2;
}
