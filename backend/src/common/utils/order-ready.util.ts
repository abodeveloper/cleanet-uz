import { OrderFulfillmentMode, OrderLifecycleStatus } from '../enums';
import { liveOrderItems } from './order-items.util';

/**
 * Buyurtma «TAYYOR» bo'lgan payt — `orders.ready_at`.
 *
 * Tayyor bo'lish muddati (`promised_at`) sexning ishini o'lchaydi: gilam
 * qadoqlanib tayyor bo'ldimi. Topshirish — boshqa savol: mijoz qachon
 * olishni xohlashi, uyda bo'lishi, omborda kutishi sexga bog'liq emas.
 * Ilgari muddat yopilish (`completed_at`) bilan solishtirilardi va
 * vaqtida qadoqlanib omborda turgan buyurtma har kuni «muddati o'tgan»
 * bo'lib chiqardi.
 *
 * Qoida:
 *  • HAMMA tirik buyum qadoqlangan yoki undan keyingi bosqichda —
 *    tayyor (`ready_at` birinchi shu payt yoziladi, keyin o'zgarmaydi);
 *  • biror buyum yana sex ishiga qaytsa (qayta yuvish) — tayyor EMAS,
 *    `ready_at` tozalanadi: mijoz gilamni kechroq oladi va muddat yana
 *    sanaladi;
 *  • qabul kutilayotgan buyum (`pending_intake`) hech narsani
 *    o'zgartirmaydi: yangi buyurtmada hali tayyor emas, mijoz qabul
 *    qilmay qaytgan buyurtma esa tayyorligicha qoladi (bu sexning
 *    kechikishi emas).
 *
 * Faqat SEX oqimida. Joyida yuvishda tayyor bo'lish bosqichi yo'q.
 */

/** Qadoqlangan va undan keyingi bosqichlar — buyum tayyor. */
export const READY_ITEM_STATUSES: readonly OrderLifecycleStatus[] = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
];

/** Buyum hali sexda ishlanmoqda yoki sexga yetib kelmagan. */
const NOT_READY_ITEM_STATUSES: readonly OrderLifecycleStatus[] = [
  OrderLifecycleStatus.PENDING,
  OrderLifecycleStatus.IN_TRANSIT,
  OrderLifecycleStatus.QUEUED,
  OrderLifecycleStatus.WASHING,
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
];

/** SQL aksi — `order_items.item_status IN (...)` uchun. */
export const READY_ITEM_STATUSES_SQL = READY_ITEM_STATUSES.map(
  (s) => `'${s}'`,
).join(', ');

export type ReadyInput = {
  fulfillmentMode?: OrderFulfillmentMode | string | null;
  readyAt: Date | null;
  items: { itemStatus: OrderLifecycleStatus }[];
};

/** Buyumlar holatidan `ready_at` ning yangi qiymati. */
export function nextReadyAt(order: ReadyInput, now = new Date()): Date | null {
  if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) return null;
  const live = liveOrderItems(order.items);
  if (live.length === 0) return order.readyAt;
  const statuses = live.map((i) => i.itemStatus);
  if (statuses.some((s) => NOT_READY_ITEM_STATUSES.includes(s))) return null;
  if (statuses.every((s) => READY_ITEM_STATUSES.includes(s))) {
    return order.readyAt ?? now;
  }
  // Aralash (masalan biri qabul kutmoqda, qolgani tayyor) — o'zgarmaydi.
  return order.readyAt;
}
