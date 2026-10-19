import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import { L } from '../telegram-bot/telegram-locale';

export type CustomerStageState = 'done' | 'current' | 'todo';

export type CustomerStage = { title: string; state: CustomerStageState };

type StageDef = { title: () => string; statuses: OrderLifecycleStatus[] };

const S = OrderLifecycleStatus;

/**
 * Mijoz ko'radigan bosqichlar — ichki holatlar emas, MIJOZ uchun ma'noli
 * qadamlar. 14 ta ichki holat mijozga kerak emas: unga «gilamim qayerda,
 * qachon qaytadi?» degan savolga javob kerak.
 *
 * Qaysi qadamlar chiziladi — buyurtmaning o'ziga qarab: mijoz o'zi olib
 * kelgan bo'lsa «Olib ketildi», o'zi olib ketadigan bo'lsa «Yo'lda» yo'q.
 * Mavjud bo'lmagan qadamni ko'rsatish «qachon olib ketishadi?» degan
 * yolg'on kutish tug'dirardi.
 */
export function customerStages(order: {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  deliveryMode?: string | null;
}): CustomerStage[] {
  if (order.status === S.CANCELLED) return [];

  const defs: StageDef[] =
    order.fulfillmentMode === OrderFulfillmentMode.ON_SITE
      ? [
          { title: () => L('Tashrif rejalashtirildi', 'Визит запланирован'), statuses: [S.PENDING] },
          { title: () => L('Usta yo‘lda', 'Мастер в пути'), statuses: [S.IN_TRANSIT] },
          {
            title: () => L('Ish bajarilmoqda', 'Идёт работа'),
            statuses: [S.PENDING_INTAKE, S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING, S.PACKAGED],
          },
          { title: () => L('Yakunlandi', 'Завершено'), statuses: [S.COMPLETED] },
        ]
      : [
          { title: () => L('Qabul qilindi', 'Заказ принят'), statuses: [S.PENDING] },
          ...(order.pickupMode === OrderLogisticsMode.CUSTOMER
            ? []
            : [{ title: () => L('Olib ketildi', 'Забрали'), statuses: [S.IN_TRANSIT] }]),
          {
            title: () => L('Yuvilmoqda', 'Стирка'),
            statuses: [S.PENDING_INTAKE, S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING],
          },
          {
            title: () => L('Tayyor', 'Готов'),
            statuses: [S.PACKAGED, S.PENDING_STORAGE, S.IN_STORAGE, S.READY_FOR_DELIVERY],
          },
          ...(order.deliveryMode === OrderLogisticsMode.CUSTOMER
            ? []
            : [{ title: () => L('Yo‘lda', 'В пути'), statuses: [S.OUT_FOR_DELIVERY] }]),
          { title: () => L('Topshirildi', 'Передано'), statuses: [S.COMPLETED] },
        ];

  // Qadami chizilmagan holat (masalan o'zi olib ketadiganda «yetkazilmoqda»)
  // — ro'yxatdan tushib qolmasin: eng yaqin chegaraga qo'yiladi.
  let current = defs.findIndex((d) =>
    d.statuses.includes(order.status as OrderLifecycleStatus),
  );
  if (current < 0) {
    current = order.status === S.OUT_FOR_DELIVERY ? defs.length - 1 : 0;
  }
  const completed = order.status === S.COMPLETED;
  return defs.map((d, i) => ({
    title: d.title(),
    state:
      i < current || (completed && i === current)
        ? 'done'
        : i === current
          ? 'current'
          : 'todo',
  }));
}
