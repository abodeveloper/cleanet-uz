import { OrderActivityType, UserRole } from '../enums';

/**
 * Operatsiya doskalari uchun real vaqt signali.
 *
 * Payloadda MA'LUMOT yo'q — faqat «shu bo'limda nimadir o'zgardi» degan topic.
 * Mijoz signalni olib tegishli so'rovni qayta yuklaydi, ya'ni ma'lumot baribir
 * REST orqali, o'z rol filtri bilan keladi. Shu sabab kanalni tinglash hech
 * kimga ortiqcha ma'lumot bermaydi.
 */
export type OpsStreamTopic = 'workshop' | 'logistics' | 'queues';

export interface OpsStreamEvent {
  kind: 'ops';
  topic: OpsStreamTopic;
}

/** Korxona kanalini tinglaydigan rollar — «Ish jarayoni» sahifalari bor rollar. */
export const OPS_STREAM_ROLES: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.PACKAGER,
];

/**
 * Qaysi buyurtma faoliyati qaysi doskani yangilaydi.
 *
 * `Record<OrderActivityType, ...>` — ataylab to'liq: yangi faoliyat turi
 * qo'shilsa TypeScript uni shu yerda tasniflashga majbur qiladi, aks holda
 * doska jimgina eskirib qolardi. Doskaga aloqasi bo'lmagan turlar — bo'sh
 * massiv (moliya, joyida yuvish).
 */
export const OPS_TOPICS_BY_ACTIVITY: Record<
  OrderActivityType,
  OpsStreamTopic[]
> = {
  [OrderActivityType.ORDER_CREATED]: ['logistics', 'queues'],
  // Buyurtma holati — hamma doskaga ta'sir qilishi mumkin.
  [OrderActivityType.ORDER_STATUS_CHANGED]: ['workshop', 'logistics', 'queues'],
  [OrderActivityType.PICKUP_DRIVER_ASSIGNED]: ['logistics'],
  [OrderActivityType.DELIVERY_DRIVER_ASSIGNED]: ['logistics', 'queues'],
  [OrderActivityType.ITEM_STATUS_CHANGED]: ['workshop', 'queues'],
  [OrderActivityType.WASHER_JOINED]: ['workshop'],
  [OrderActivityType.WASHER_JOIN_REQUESTED]: ['workshop'],
  [OrderActivityType.WASHER_REMOVED]: ['workshop'],
  [OrderActivityType.PACKAGER_JOINED]: ['workshop'],
  [OrderActivityType.PACKAGER_JOIN_REQUESTED]: ['workshop'],
  [OrderActivityType.PACKAGER_REMOVED]: ['workshop'],
  [OrderActivityType.PAYMENT_RECEIVED]: ['queues'],
  [OrderActivityType.PAYMENT_REFUNDED]: ['queues'],
  [OrderActivityType.AMOUNT_WAIVED]: [],
  [OrderActivityType.WAIVER_REQUESTED]: [],
  [OrderActivityType.WAIVER_APPROVED]: [],
  [OrderActivityType.WAIVER_REJECTED]: [],
  [OrderActivityType.STAFF_LIABILITY_CREATED]: [],
  [OrderActivityType.STAFF_LIABILITY_SETTLED]: [],
  [OrderActivityType.DEBT_REPAID]: [],
  [OrderActivityType.PAYMENT_COLLECTED_BY_DRIVER]: ['logistics'],
  [OrderActivityType.PAYMENT_HANDOVER_CONFIRMED]: [],
  [OrderActivityType.PAYMENT_HANDOVER_REJECTED]: [],
  [OrderActivityType.ORDER_CLOSED]: ['logistics', 'queues'],
  // Baho hech qaysi ish navbatini o'zgartirmaydi.
  [OrderActivityType.CUSTOMER_RATED]: [],
  [OrderActivityType.ORDER_CANCELLED]: ['workshop', 'logistics', 'queues'],
  [OrderActivityType.ORDER_SPLIT]: ['workshop', 'queues'],
  [OrderActivityType.ORDER_CLAIMED]: ['logistics'],
  [OrderActivityType.EN_ROUTE_CONFIRMED]: ['logistics'],
  [OrderActivityType.PICKUP_ITEMS_RECORDED]: ['logistics', 'queues'],
  [OrderActivityType.DELIVERY_STARTED]: ['logistics', 'queues'],
  [OrderActivityType.DELIVERY_COMPLETED]: ['logistics', 'queues'],
  [OrderActivityType.ORDER_ITEM_CORRECTED]: ['workshop'],
  // Sexdagi joy ham shu turda yangilanadi — doskadagi joy yozuvi eskirmasin.
  [OrderActivityType.ORDER_UPDATED]: ['workshop', 'logistics', 'queues'],
  // Tarixiy tur (yangi kod yubormaydi) — xarita to'liq bo'lishi shart.
  [OrderActivityType.PRIORITY_CHANGED]: ['workshop', 'logistics', 'queues'],
  // Tur va shoshilinch — hamma doskada tartib/badge yangilansin.
  [OrderActivityType.ORDER_TYPE_CHANGED]: ['workshop', 'logistics', 'queues'],
  [OrderActivityType.ORDER_MARKED_URGENT]: ['workshop', 'logistics', 'queues'],
  [OrderActivityType.ORDER_URGENT_CLEARED]: ['workshop', 'logistics', 'queues'],
  // Va'da suriladi — muddat bo'yicha saralash o'zgaradi.
  [OrderActivityType.PROMISE_RECALCULATED]: ['workshop', 'logistics', 'queues'],
  [OrderActivityType.ORDER_ITEMS_ADDED]: ['workshop', 'queues'],
  [OrderActivityType.ORDER_ITEM_REMOVED]: ['workshop', 'queues'],
  // Buyum buyurtmadan chiqdi/qaytdi — sex navbati va ro'yxatlar o'zgaradi.
  [OrderActivityType.ORDER_ITEM_CANCELLED]: ['workshop', 'queues'],
  [OrderActivityType.ORDER_ITEM_LOST]: ['workshop', 'queues'],
  // Qabulda aniqlangan nomuvofiqlik — qabul navbati va logistika o'zgaradi.
  [OrderActivityType.ORDER_ITEM_NOT_ARRIVED]: ['workshop', 'queues', 'logistics'],
  [OrderActivityType.ORDER_ITEM_EXTRA_ARRIVED]: [
    'workshop',
    'queues',
    'logistics',
  ],
  [OrderActivityType.ORDER_ITEM_FOUND]: ['workshop', 'queues'],
  // Yo'qotish ISHI — tergov o'qi, doskalarga tegmaydi: buyumning o'zi
  // qayerdaligi «topildi»/«bekor qilindi» hodisalari bilan yangilanadi.
  [OrderActivityType.LOSS_CASE_RESOLVED]: [],
  [OrderActivityType.LOSS_CASE_REOPENED]: [],
  [OrderActivityType.STORAGE_REQUESTED]: ['queues'],
  [OrderActivityType.RETURNED_FROM_DELIVERY]: ['logistics', 'queues'],
  [OrderActivityType.RETURNED_FOR_REWASH]: ['workshop', 'queues'],
  // Pul haqidagi hodisa — navbat/doskalarni yangilashga sabab yo'q.
  [OrderActivityType.REWASH_CHARGED]: [],
  [OrderActivityType.ITEM_WORK]: ['workshop', 'queues'],
  [OrderActivityType.INTAKE_PENDING]: ['logistics', 'queues'],
  // Topshirish bekor qilindi — buyurtma qabul navbatidan chiqib,
  // haydovchining «Mashinada» ro'yxatiga qaytadi.
  [OrderActivityType.PICKUP_HANDOVER_UNDONE]: ['logistics', 'queues'],
  // Shartnoma rasmi navbatni o'zgartirmaydi — faqat buyurtma kartasi.
  [OrderActivityType.CONTRACT_ATTACHED]: ['logistics'],
  [OrderActivityType.CONTRACT_SKIPPED]: ['logistics'],
  [OrderActivityType.INTAKE_CONFIRMED]: ['workshop', 'queues'],
  [OrderActivityType.DISPATCH_STAFF_HANDED]: ['logistics', 'queues'],
  [OrderActivityType.DISPATCH_DRIVER_RECEIVED]: ['logistics', 'queues'],
  [OrderActivityType.DISPATCH_CONFIRMED]: ['logistics', 'queues'],
  [OrderActivityType.DISPATCH_UNDONE]: ['logistics', 'queues'],
  // Qaytarish bekor qilindi — buyurtma qabul navbatidan chiqib,
  // haydovchining yo'ldagi ro'yxatiga qaytadi.
  [OrderActivityType.RETURN_HANDOVER_UNDONE]: ['logistics', 'queues'],
  [OrderActivityType.STORAGE_CONFIRMED]: ['queues'],
  [OrderActivityType.STORAGE_UPDATED]: ['queues'],
  [OrderActivityType.RETRIEVED_FROM_STORAGE]: ['logistics', 'queues'],
  // Sexga topshirildi — /intake (logistics) yangilanadi; yuvish navbatiga hali yo‘q.
  [OrderActivityType.CUSTOMER_DROPOFF_CONFIRMED]: ['logistics', 'queues'],
  [OrderActivityType.CUSTOMER_COLLECTED]: ['queues'],
  [OrderActivityType.LOGISTICS_MODE_CHANGED]: ['logistics', 'queues'],
  // Joyida yuvish oqimi doskalarga tushmaydi (sex — WORKSHOP, logistika —
  // ON_SITE ni chetlaydi), navbat sahifalariga ham kirmaydi.
  [OrderActivityType.ON_SITE_WASHER_ASSIGNED]: [],
  [OrderActivityType.ON_SITE_EN_ROUTE]: [],
  [OrderActivityType.ON_SITE_COMPLETED]: [],
  [OrderActivityType.ON_SITE_REWASH_REQUESTED]: [],
  [OrderActivityType.PAYMENT_COLLECTED_BY_ON_SITE_WASHER]: [],
  // Haydovchi mijozga yetib keldi — dispetcher taxtasida «Mijoz oldida».
  [OrderActivityType.DRIVER_ARRIVED]: ['logistics'],
};
