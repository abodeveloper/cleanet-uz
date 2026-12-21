import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
} from '../../common/enums';
import { businessDayKeyOf } from '../../common/utils/business-time.util';
import { getAppLocale, L } from '../telegram-bot/telegram-locale';

export type CustomerStageState = 'done' | 'current' | 'todo';

/** `at` — qadam BOSHLANGAN payt, faqat buyurtmada aniq yozilgan bo'lsa (taxmin yo'q). */
export type CustomerStage = { title: string; state: CustomerStageState; at?: Date | null };

type StageDef = { title: () => string; statuses: OrderLifecycleStatus[]; at?: Date | null };

const S = OrderLifecycleStatus;

/**
 * Mijoz ko'radigan bosqichlar — ichki holatlar emas, MIJOZ uchun ma'noli
 * qadamlar. 14 ta ichki holat mijozga kerak emas: unga «gilamim qayerda,
 * qachon qaytadi?» degan savolga javob kerak.
 *
 * Qaysi qadamlar chiziladi — buyurtmaning o'ziga qarab: mijoz o'zi olib
 * kelgan bo'lsa «Olib ketildi» o'rnida «Sexga topshirildi», o'zi olib
 * ketadigan bo'lsa «Yo'lda» yo'q. Mavjud bo'lmagan qadamni ko'rsatish
 * «qachon olib ketishadi?» degan yolg'on kutish tug'dirardi.
 */
export function customerStages(order: {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  deliveryMode?: string | null;
  pickupInVanAt?: Date | null;
  createdAt?: Date | null;
  pickupEnRouteAt?: Date | null;
  pickedUpAt?: Date | null;
  readyAt?: Date | null;
  deliveryEnRouteAt?: Date | null;
  deliveredAt?: Date | null;
  completedAt?: Date | null;
}): CustomerStage[] {
  if (order.status === S.CANCELLED) return [];

  const defs: StageDef[] =
    order.fulfillmentMode === OrderFulfillmentMode.ON_SITE
      ? [
          // Bosh qadam o'tgan voqea; kutish (`pending`) — usta kelishi.
          // Ilgari joriy qadam «Tashrif rejalashtirildi» edi va yonida
          // tashrif emas, buyurtma OCHILGAN vaqt turardi.
          { title: () => L('Buyurtma ochildi', 'Заказ оформлен', 'Order placed'), statuses: [], at: order.createdAt },
          {
            title: () =>
              order.status === S.PENDING
                ? L('Yuvuvchi kelishi kutilmoqda', 'Ждём мойщика', 'Waiting for the washer')
                : order.status === S.IN_TRANSIT
                  ? L('Yuvuvchi yo‘lda', 'Мойщик в пути', 'Washer on the way')
                  : L('Yuvuvchi keldi', 'Мойщик приехал', 'Washer arrived'),
            statuses: [S.PENDING, S.IN_TRANSIT],
            // Kelgan payt alohida yozilmaydi — ish boshlangani (`picked_up_at`).
            at: order.status === S.IN_TRANSIT ? order.pickupEnRouteAt : order.pickedUpAt,
          },
          {
            title: () => L('Ish bajarilmoqda', 'Идёт работа', 'Work in progress'),
            statuses: [S.PENDING_INTAKE, S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING, S.PACKAGED],
            at: order.pickedUpAt,
          },
          { title: () => L('Yakunlandi', 'Завершено', 'Completed'), statuses: [S.COMPLETED], at: order.completedAt },
        ]
      : [
          // «Buyurtma ochildi» — doim o'tgan qadam (ochilgan payt). Kutish
          // holati (`pending`) KEYINGI qadamga tegishli: «Olib ketish
          // kutilmoqda» yoki «Sexga olib kelishingiz kutilmoqda». Ilgari joriy
          // qadam «Qabul qilindi» edi va «Olib ketildi» bilan bir ma'noda
          // o'qilardi — gilam hali mijozda turganda.
          { title: () => L('Buyurtma ochildi', 'Заказ оформлен', 'Order placed'), statuses: [], at: order.createdAt },
          order.pickupMode === OrderLogisticsMode.CUSTOMER
            ? {
                title: () =>
                  order.status === S.PENDING
                    ? L('Bizga olib kelishingiz kutilmoqda', 'Ждём заказ в цехе', 'Waiting for you to drop it off')
                    : L('Yuvishga topshirildi', 'Сдан в цех', 'Dropped off'),
                statuses: [S.PENDING],
                at: order.pickedUpAt,
              }
            : {
                // `in_transit` — haydovchi YO'LGA chiqqan paytdan: gilam hali
                // mijozda. «Olib ketildi» faqat mashinaga olingach.
                title: () =>
                  order.status === S.PENDING
                    ? L('Olib ketish kutilmoqda', 'Ожидает забора', 'Waiting for pickup')
                    : order.status === S.IN_TRANSIT && !order.pickupInVanAt
                      ? L('Haydovchi yo‘lda', 'Водитель в пути', 'Driver on the way')
                      : L('Olib ketildi', 'Забрали', 'Picked up'),
                statuses: [S.PENDING, S.IN_TRANSIT],
                at: order.pickupInVanAt ?? order.pickupEnRouteAt,
              },
          {
            // Joriy qadam nomi — HOLATNING o'zi (karta sarlavhasi bilan bir):
            // «Sexga yetib keldi» paytida bosqich «Yuvilmoqda» deb turardi.
            title: () =>
              order.status === S.PENDING_INTAKE
                ? L('Yuvishga qabul qilindi', 'Заказ в цехе', 'Arrived at the workshop')
                : order.status === S.QUEUED
                  ? L('Yuvish navbatida', 'В очереди на стирку', 'Queued for washing')
                  : order.status === S.WASHED
                    ? L('Yuvildi', 'Постирано', 'Washed')
                    : order.status === S.PACKAGING
                      ? L('Qadoqlanmoqda', 'Упаковывается', 'Being packed')
                      : L('Yuvilmoqda', 'Стирка', 'Washing'),
            statuses: [S.PENDING_INTAKE, S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING],
          },
          {
            title: () => L('Tayyor', 'Готов', 'Ready'),
            statuses: [S.PACKAGED, S.PENDING_STORAGE, S.IN_STORAGE, S.READY_FOR_DELIVERY],
            at: order.readyAt,
          },
          ...(order.deliveryMode === OrderLogisticsMode.CUSTOMER
            ? []
            : [{ title: () => L('Yo‘lda', 'В пути', 'On the way'), statuses: [S.OUT_FOR_DELIVERY], at: order.deliveryEnRouteAt }]),
          { title: () => L('Topshirildi', 'Передано', 'Delivered'), statuses: [S.COMPLETED], at: order.deliveredAt ?? order.completedAt },
        ];

  // Qadami chizilmagan holat (masalan o'zi olib ketadiganda «yetkazilmoqda»)
  // — ro'yxatdan tushib qolmasin: eng yaqin chegaraga qo'yiladi.
  let current = defs.findIndex((d) =>
    d.statuses.includes(order.status as OrderLifecycleStatus),
  );
  if (current < 0) {
    current = order.status === S.OUT_FOR_DELIVERY ? defs.length - 1 : 1;
  }
  const completed = order.status === S.COMPLETED;
  return defs.map((d, i) => {
    const state: CustomerStageState =
      i < current || (completed && i === current)
        ? 'done'
        : i === current
          ? 'current'
          : 'todo';
    // Vaqt faqat o'tgan/joriy qadamda — kelajak qadamda eski (masalan qayta
    // yuvishdan oldingi) vaqt yolg'on bo'lardi.
    return { title: d.title(), state, at: state === 'todo' ? null : (d.at ?? null) };
  });
}

/**
 * Kabinet bosqich RASMI — qaysi sahna chiziladi (frontend
 * `CustomerStageArt`). Server hal qiladi: olib ketish turi va gilam
 * mashinaga olingani faqat shu yerda bor. Kalitlar ro'yxati frontend
 * `customer-stage-scene.ts` bilan bir xil (guard).
 */
export const CUSTOMER_STAGE_SCENES = [
  'pickupWait',
  'dropOffWait',
  'driverComing',
  'pickedUp',
  'washing',
  'ready',
  'delivering',
  'delivered',
  'visitWait',
  'washerComing',
  'onSiteWorking',
  'onSiteDone',
] as const;
export type CustomerStageScene = (typeof CUSTOMER_STAGE_SCENES)[number];

const WASHING_STATUSES: string[] = [S.PENDING_INTAKE, S.QUEUED, S.WASHING, S.WASHED, S.PACKAGING];
const READY_STATUSES: string[] = [S.PACKAGED, S.PENDING_STORAGE, S.IN_STORAGE, S.READY_FOR_DELIVERY];

export function customerStageScene(order: {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  pickupInVanAt?: Date | null;
}): CustomerStageScene | null {
  const st = order.status;
  if (st === S.CANCELLED) return null;
  if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
    if (st === S.PENDING) return 'visitWait';
    if (st === S.IN_TRANSIT) return 'washerComing';
    if (st === S.COMPLETED) return 'onSiteDone';
    return 'onSiteWorking';
  }
  if (st === S.PENDING) {
    return order.pickupMode === OrderLogisticsMode.CUSTOMER ? 'dropOffWait' : 'pickupWait';
  }
  if (st === S.IN_TRANSIT) return order.pickupInVanAt ? 'pickedUp' : 'driverComing';
  if (WASHING_STATUSES.includes(st)) return 'washing';
  if (READY_STATUSES.includes(st)) return 'ready';
  if (st === S.OUT_FOR_DELIVERY) return 'delivering';
  if (st === S.COMPLETED) return 'delivered';
  return null;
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
  if (c.kind === 'master') return L('Yuvuvchi yo‘lda', 'Мойщик в пути', 'Washer on the way');
  return c.state === 'arrived'
    ? L('Haydovchi yetib keldi', 'Водитель приехал', 'Driver has arrived')
    : L('Haydovchi yo‘lda', 'Водитель в пути', 'Driver on the way');
}

/** Sarlavha ostidagi izoh — sarlavhaga zid bo'lmasin («yetib keldi» ostida «yo'lda» emas). */
export function courierStatusHint(c: CustomerCourier): string {
  if (c.state === 'arrived') {
    return c.kind === 'master'
      ? L('Yuvuvchi manzilingizda.', 'Мойщик у вас.', 'The washer is at your address.')
      : L('Haydovchi manzilingizda.', 'Водитель у вас.', 'The driver is at your address.');
  }
  return c.kind === 'master'
    ? L('Yuvuvchi manzilingizga yo‘lda — kerak bo‘lsa unga to‘g‘ridan-to‘g‘ri qo‘ng‘iroq qiling.', 'Мойщик едет к вам — при необходимости позвоните ему напрямую.', 'The washer is on the way — call them directly if needed.')
    : L('Haydovchi manzilingizga yo‘lda — kerak bo‘lsa unga to‘g‘ridan-to‘g‘ri qo‘ng‘iroq qiling.', 'Водитель едет к вам — при необходимости позвоните ему напрямую.', 'The driver is on the way — call them directly if needed.');
}

/** Buyumning turi — Mini App rasmi shundan (ko'rpa buyurtmasiga gilam chizilmasin). */
export type CustomerItemKind = 'carpet' | 'quilt' | 'curtain' | 'other';

const ITEM_KINDS: [RegExp, CustomerItemKind][] = [
  [/gilam|ковер|ковр|palas|palos|палас|kovr/i, 'carpet'],
  [/parda|штор|tul|tyul/i, 'curtain'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш|matras|матрас/i, 'quilt'],
];

/**
 * Buyurtmaning asosiy buyumi — tirik buyumlar xizmati nomidan. Gilam bo'lsa
 * gilam (eng ko'p uchraydigan va rasmi eng aniq), aks holda eng ko'p turi.
 * Buyum hali yozilmagan — `null` (rasm umumiy gilam bo'lib qoladi).
 */
export function customerItemKind(
  items: { serviceName?: string | null; kind?: string | null; terminal?: boolean }[],
): CustomerItemKind | null {
  // Xizmatning O'Z turi (`item_kind`) ustun; yumshoq mebelning sahnasi yo'q — «other».
  const own = (k: string | null | undefined): CustomerItemKind | null =>
    k === 'carpet' || k === 'quilt' || k === 'curtain'
      ? k
      : // Yostiq, adyol va matras sahnada ko'rpaga eng yaqin — gilam chizilmasin.
        k === 'pillow' || k === 'blanket' || k === 'mattress'
        ? 'quilt'
        : k
          ? 'other'
          : null;
  const kinds = items
    .filter((i) => !i.terminal && (i.serviceName || i.kind))
    .map(
      (i) =>
        own(i.kind) ??
        ITEM_KINDS.find(([re]) => re.test(i.serviceName ?? ''))?.[1] ??
        'other',
    );
  if (!kinds.length) return null;
  if (kinds.includes('carpet')) return 'carpet';
  const count = new Map<CustomerItemKind, number>();
  for (const k of kinds) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** Biznes (Toshkent) kuni bo'yicha necha kun o'tdi; muddat hali kelmagan yoki yo'q — `null`. */
export function overdueDays(dueAt: Date | null | undefined, now: Date = new Date()): number | null {
  if (!dueAt) return null;
  const day = (d: Date) => Date.parse(`${businessDayKeyOf(d)}T00:00:00Z`);
  const n = Math.round((day(now) - day(new Date(dueAt))) / 86_400_000);
  return n > 0 ? n : null;
}

/**
 * Yakunlangan buyurtma sarlavhasi PUL holatidan: qarz qolgan bo'lsa shuni
 * aytadi (muddati o'tgani bilan), to'langan bo'lsa — yopilgan. «Rahmat»
 * har safar takrorlanib ma'nosiz edi (foydalanuvchi rad etgan). Botdagi
 * `customerFacingStatus` tegilmaydi — bu faqat Kabinet ko'rinishi.
 */
export function closedOrderStatus(input: {
  onSite: boolean;
  remaining: number;
  due: string | null;
  overdue: number | null;
}): { title: string; hint: string } {
  const done = input.onSite
    ? L('Ish yakunlandi', 'Работа завершена', 'Work completed')
    : L('Topshirildi', 'Передано', 'Delivered');
  if (input.remaining <= 0) {
    return { title: done, hint: L('To‘lov to‘liq — buyurtma yopildi.', 'Оплачено полностью — заказ закрыт.', 'Paid in full — order closed.') };
  }
  const title = L(`${done} — qarz qoldi`, `${done} — остался долг`, `${done} — balance due`);
  if (input.overdue && input.due) {
    return {
      title,
      hint: L(
        `To‘lash muddati o‘tgan: ${input.due} (${input.overdue} kun oldin).`,
        `Срок оплаты прошёл: ${input.due} (${input.overdue} дн. назад).`,
        `Payment overdue: ${input.due} (${input.overdue} days ago).`,
      ),
    };
  }
  if (input.due) {
    return { title, hint: L(`To‘lash muddati: ${input.due}.`, `Оплатить до: ${input.due}.`, `Pay by ${input.due}.`) };
  }
  return { title, hint: L('Qolgan summani to‘lash kerak.', 'Нужно оплатить остаток.', 'The remaining amount needs to be paid.') };
}

const WEEKDAY_FULL: Record<'uz' | 'ru' | 'en', string[]> = {
  uz: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'],
  ru: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};

/**
 * «Aloqa» sahifasi uchun ish vaqti — bitta matn emas, qatorlar: ish kunlari
 * va soati, dam olish kunlari. Ma'lumot bot sozlamasidagi YAGONA oraliqdan
 * (`customer_bot_settings.hours`) — kun bo'yicha har xil soat tizimda yo'q.
 */
export function hoursView(
  hours: { days: number[]; open: number; close: number } | null,
  locale: 'uz' | 'ru',
  clock: (minute: number) => string,
): { days: string; time: string; off: string | null; close: string } | null {
  if (!hours || !hours.days.length) return null;
  const names = WEEKDAY_FULL[getAppLocale() === 'en' ? 'en' : locale];
  const days = [...hours.days].sort((a, b) => a - b);
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  const dayText =
    days.length === 7
      ? L('Har kuni', 'Ежедневно', 'Every day')
      : contiguous && days.length > 2
        ? `${names[days[0] - 1]} — ${names[days[days.length - 1] - 1]}`
        : days.map((d) => names[d - 1]).join(', ');
  const off = [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.includes(d)).map((d) => names[d - 1]);
  return {
    days: dayText,
    time: `${clock(hours.open)}–${clock(hours.close)}`,
    off: off.length ? off.join(', ') : null,
    close: clock(hours.close),
  };
}

/** So'rovda mijoz tanlagan vaqt — mijoz tilida (bot «Qachon?» tugmalari bilan bir ma'no). */
export function requestWhenText(when: 'today' | 'tomorrow' | 'agree' | null | undefined): string {
  if (when === 'today') return L('Bugun', 'Сегодня', 'Today');
  if (when === 'tomorrow') return L('Ertaga', 'Завтра', 'Tomorrow');
  return L('Qo‘ng‘iroqda kelishiladi', 'Согласуем по телефону', 'Agreed by phone');
}
