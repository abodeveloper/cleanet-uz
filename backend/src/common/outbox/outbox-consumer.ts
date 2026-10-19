import { OrderActivityType } from '../enums';
import type { OrderActivityEvent } from '../events/order-activity.event';

/**
 * Navbatdan hodisa oladigan iste'molchilar.
 *
 * Har biri o'z qatorini oladi: bittasi yiqilsa boshqasi ta'sirlanmaydi va
 * faqat yiqilgani qayta uriniladi. Ilgari hammasi bitta `EventEmitter2` ga
 * osilgan edi va har biri o'z xatosini yutib yuborardi.
 */
export enum OutboxConsumer {
  /** Xodimga bildirishnoma (in-app, Telegram, push). */
  NOTIFICATIONS = 'notifications',
  /** Yetkazishdan keyingi sifat qo'ng'irog'ini rejalashtirish. */
  QUALITY_FOLLOW_UP = 'quality_follow_up',
  /** Buyurtma ochilganda ochiq sotuv qo'ng'irog'ini «converted» qilish. */
  SALES_FOLLOW_UP = 'sales_follow_up',
}

/** Sifat qo'ng'irog'ini uyg'otadigan hodisalar. */
export const QUALITY_FOLLOW_UP_TRIGGERS: OrderActivityType[] = [
  // Ikkalasi ham «mijozga topshirildi» degani — qaysi oqim ishlatilishiga
  // qarab biri chiqadi (to'lovsiz yetkazish / to'lov bilan yopish).
  OrderActivityType.DELIVERY_COMPLETED,
  OrderActivityType.ORDER_CLOSED,
  // Mijoz botda baholadi — qo'ng'iroq shu baho bilan yopiladi yoki
  // birinchi navbatga chiqadi (`QualityFollowUpHandler.applyBotRating`).
  OrderActivityType.CUSTOMER_RATED,
];

/** Sotuv konversiyasini uyg'otadigan hodisalar. */
export const SALES_FOLLOW_UP_TRIGGERS: OrderActivityType[] = [
  OrderActivityType.ORDER_CREATED,
];

/**
 * Qaysi iste'molchi qaysi hodisalarda navbatga qator oladi.
 *
 * `'all'` — har bir hodisada (bildirishnoma routeri o'zi qaror qiladi).
 * Ro'yxat bo'lsa — faqat o'sha hodisalarda qator yoziladi: keraksiz qatorlar
 * jadvalni shishirmasin.
 *
 * Bu ro'yxat handler'lar bilan BIR MANBADAN keladi (yuqoridagi konstantalar),
 * shuning uchun «handler tinglaydi, lekin qator yozilmaydi» holati bo'lmaydi.
 */
export const OUTBOX_CONSUMER_TRIGGERS: Record<
  OutboxConsumer,
  OrderActivityType[] | 'all'
> = {
  [OutboxConsumer.NOTIFICATIONS]: 'all',
  [OutboxConsumer.QUALITY_FOLLOW_UP]: QUALITY_FOLLOW_UP_TRIGGERS,
  [OutboxConsumer.SALES_FOLLOW_UP]: SALES_FOLLOW_UP_TRIGGERS,
};

/** Shu hodisa uchun qator oladigan iste'molchilar. */
export function consumersFor(
  activityType: OrderActivityType,
): OutboxConsumer[] {
  return (Object.keys(OUTBOX_CONSUMER_TRIGGERS) as OutboxConsumer[]).filter(
    (consumer) => {
      const triggers = OUTBOX_CONSUMER_TRIGGERS[consumer];
      return triggers === 'all' || triggers.includes(activityType);
    },
  );
}

/** Handler'larni DI orqali yig'ish uchun token (kanal ro'yxatiga o'xshash). */
export const OUTBOX_HANDLERS = Symbol('OUTBOX_HANDLERS');

/**
 * Navbat qatorini ishlaydigan handler.
 *
 * `handle` xato tashlasa qator navbatda qoladi va qayta uriniladi — shuning
 * uchun handler IDEMPOTENT bo'lishi SHART: ikkinchi chaqiruvda ish
 * takrorlanmasligi kerak.
 */
export interface OutboxHandler {
  readonly consumer: OutboxConsumer;
  handle(event: OrderActivityEvent): Promise<void>;
}
