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
  pickupInVanAt?: Date | null;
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
            : [
                {
                  // `in_transit` — haydovchi YO'LGA chiqqan paytdan: gilam hali
                  // mijozda. «Olib ketildi» faqat mashinaga olingach.
                  title: () =>
                    order.status === S.IN_TRANSIT && !order.pickupInVanAt
                      ? L('Haydovchi yo‘lda', 'Водитель в пути')
                      : L('Olib ketildi', 'Забрали'),
                  statuses: [S.IN_TRANSIT],
                },
              ]),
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

/** Mijozga kelayotgan xodim — ismi va raqami (rahbar qarori, botdagi bilan bir). */
export type CustomerCourier = {
  kind: 'driver' | 'master';
  name: string;
  phone: string | null;
  state: 'coming' | 'arrived';
};

type Person = { fullName?: string | null; phone?: string | null } | null | undefined;

/**
 * Hozir mijozga KIM kelyapti — faqat haqiqatan yo'lga chiqqan bo'lsa:
 * olib ketishda «Yo'ldaman» bosilgan va gilam hali mashinaga olinmagan,
 * yetkazishda «Yetkazishni boshlash» bosilgan, joyida — usta yo'lda.
 * Faqat tayinlangan (hali chiqmagan) haydovchi ATAYLAB ko'rsatilmaydi —
 * u boshqa buyurtmaga ketishi mumkin. `arrivedLegs` — `visitArrivedAt`
 * bo'lgan bosqichlar.
 */
export function customerCourier(
  order: {
    status: string;
    fulfillmentMode?: string | null;
    pickupInVanAt?: Date | null;
    deliveryEnRouteAt?: Date | null;
    driver?: Person;
    deliveryDriver?: Person;
    onSiteWasher?: Person;
  },
  arrivedLegs: ReadonlySet<string> = new Set(),
): CustomerCourier | null {
  const make = (
    kind: CustomerCourier['kind'],
    p: Person,
    leg: string | null,
  ): CustomerCourier | null => {
    const name = p?.fullName?.trim();
    if (!name) return null;
    return {
      kind,
      name,
      phone: p?.phone?.trim() || null,
      state: leg && arrivedLegs.has(leg) ? 'arrived' : 'coming',
    };
  };
  if (order.status === S.IN_TRANSIT) {
    if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
      return make('master', order.onSiteWasher, null);
    }
    return order.pickupInVanAt ? null : make('driver', order.driver, 'pickup');
  }
  if (order.status === S.OUT_FOR_DELIVERY && order.deliveryEnRouteAt) {
    return make('driver', order.deliveryDriver, 'delivery');
  }
  return null;
}

/** Kelayotgan xodimga mos sarlavha — umumiy «Buyurtmangiz olinmoqda» o'rniga. */
export function courierStatusTitle(c: CustomerCourier): string {
  if (c.kind === 'master') return L('Usta yo‘lda', 'Мастер в пути');
  return c.state === 'arrived'
    ? L('Haydovchi yetib keldi', 'Водитель приехал')
    : L('Haydovchi yo‘lda', 'Водитель в пути');
}

/** Sarlavha ostidagi izoh — sarlavhaga zid bo'lmasin («yetib keldi» ostida «yo'lda» emas). */
export function courierStatusHint(c: CustomerCourier): string {
  if (c.state === 'arrived') {
    return c.kind === 'master'
      ? L('Usta manzilingizda.', 'Мастер у вас.')
      : L('Haydovchi manzilingizda.', 'Водитель у вас.');
  }
  return c.kind === 'master'
    ? L('Usta manzilingizga yo‘lda — kerak bo‘lsa unga to‘g‘ridan-to‘g‘ri qo‘ng‘iroq qiling.', 'Мастер едет к вам — при необходимости позвоните ему напрямую.')
    : L('Haydovchi manzilingizga yo‘lda — kerak bo‘lsa unga to‘g‘ridan-to‘g‘ri qo‘ng‘iroq qiling.', 'Водитель едет к вам — при необходимости позвоните ему напрямую.');
}
