import { orderDiscountBase } from '../../common/utils/addon-pricing.util';
import { localizedAddonName } from '../../common/utils/service-addons.util';
import {
  ruleThreshold,
  type ServicePriceRule,
} from '../../common/utils/price-rules.util';
import {
  orderWindow,
  timeWindowLabel,
  windowDeadline,
} from '../../common/utils/time-window.util';
import {
  OrderDiscountType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  ServiceUnitType,
  isTerminalItemStatus,
} from '../../common/enums';
import {
  computeOrderDiscountBreakdown,
  itemPriceParts,
  mergeWorkLines,
  resolveOrderDiscountInputs,
} from '../../common/utils/order-pricing.util';
import {
  businessDateTimeLabel,
  businessDayKeyOf,
} from '../../common/utils/business-time.util';
import { getAppLocale, getBotLocale, L } from './telegram-locale';
import { localizedService, serviceItemKind } from '../../common/settings/service-catalog';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { card, esc, fact, head, muted } from './telegram-copy';

/** Xodim / ichki bot — qisqa holat nomlari. */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  [OrderLifecycleStatus.PENDING]: 'Olib kelish kutilmoqda',
  [OrderLifecycleStatus.IN_TRANSIT]: "Yo'lda",
  [OrderLifecycleStatus.QUEUED]: 'Yuvilishi kerak',
  [OrderLifecycleStatus.WASHING]: 'Yuvilmoqda',
  [OrderLifecycleStatus.WASHED]: 'Yuvildi',
  [OrderLifecycleStatus.PACKAGING]: 'Qadoqlanmoqda',
  [OrderLifecycleStatus.PACKAGED]: 'Qadoqlandi',
  [OrderLifecycleStatus.PENDING_INTAKE]: 'Qabul qilinishi kutilmoqda',
  [OrderLifecycleStatus.PENDING_STORAGE]: "Omborga qo'yilmoqda",
  [OrderLifecycleStatus.IN_STORAGE]: 'Omborda',
  [OrderLifecycleStatus.READY_FOR_DELIVERY]: 'Yetkazishga tayyor',
  [OrderLifecycleStatus.OUT_FOR_DELIVERY]: 'Yetkazilmoqda',
  [OrderLifecycleStatus.COMPLETED]: 'Yetkazildi',
  [OrderLifecycleStatus.CANCELLED]: 'Bekor qilingan',
};

export type CustomerStatusView = {
  emoji: string;
  /** Qisqa, mijoz tilida sarlavha. */
  title: string;
  /** Nima bo‘layotganini oddiy gap bilan. */
  hint: string;
};

/**
 * Platforma statusini mijoz tushunadigan tilga o‘giradi.
 * «Yo‘lda», «queued» kabi ichki atamalar mijozga chiqmaydi.
 */
export function customerFacingStatus(
  status: string,
  fulfillmentMode?: string | null,
  /** Mijoz o'zi olib keladimi (`customer`) — kutish holatining matni shunga bog'liq. */
  pickupMode?: string | null,
): CustomerStatusView {
  const onSite = fulfillmentMode === OrderFulfillmentMode.ON_SITE;

  switch (status) {
    case OrderLifecycleStatus.PENDING:
      return onSite
        ? {
            emoji: '📅',
            title: L('Yuvuvchi kelishi kutilmoqda', 'Ждём мойщика', 'Waiting for the washer'),
            hint: L('Yuvuvchi kelishilgan vaqtda manzilingizga boradi.', 'Мойщик приедет по вашему адресу в согласованное время.', 'Our washer will come to your address at the agreed time.'),
          }
        : pickupMode === OrderLogisticsMode.CUSTOMER
          ? {
              emoji: '📝',
              title: L('Bizga olib kelishingiz kutilmoqda', 'Ждём заказ в цехе', 'Waiting for you to drop it off'),
              hint: L('Buyurtmangizni bizga olib keling — qabul qilgach yuvishni boshlaymiz.', 'Привезите заказ в цех — после приёма начнём стирку.', 'Bring your order to the workshop — we start washing once it is checked in.'),
            }
          : {
              emoji: '📝',
              title: L('Olib ketish kutilmoqda', 'Ожидает забора', 'Waiting for pickup'),
              hint: L('Haydovchi buyurtmangizni manzilingizdan olib ketadi.', 'Водитель заберёт заказ по вашему адресу.', 'A driver will pick up your order from your address.'),
            };
    case OrderLifecycleStatus.IN_TRANSIT:
      // Joyida yuvishda keladigan odam — usta, haydovchi EMAS.
      if (onSite) {
        return {
          emoji: '🚐',
          title: L('Yuvuvchi yo‘lda', 'Мойщик в пути', 'Washer on the way'),
          hint: L('Yuvuvchi manzilingizga yo‘lda.', 'Мойщик едет к вам.', 'The washer is on the way to you.'),
        };
      }
      return {
        emoji: '🚚',
        title: L('Buyurtmangiz olinmoqda', 'Заказ забирают', 'Picking up your order'),
        hint: L('Haydovchi manzilingizga yo‘lda yoki buyurtmangizni olib ketmoqda.', 'Водитель едет к вам или уже везёт заказ.', 'The driver is on the way to you or is bringing your order.'),
      };
    case OrderLifecycleStatus.PENDING_INTAKE:
      return {
        emoji: '🏭',
        title: L('Yuvishga qabul qilindi', 'Заказ в цехе', 'Arrived at the workshop'),
        hint: L('Buyurtmangiz qabul qilinmoqda — tez orada ish boshlanadi.', 'Заказ принимают — скоро начнём работу.', 'Your order is being checked in — work will start soon.'),
      };
    case OrderLifecycleStatus.QUEUED:
      return onSite
        ? {
            emoji: '⏳',
            title: L('Ish navbatida', 'В очереди', 'In the queue'),
            hint: L('Yuvuvchi tez orada ishni boshlaydi.', 'Мойщик скоро начнёт работу.', 'The washer will start soon.'),
          }
        : {
            emoji: '⏳',
            title: L('Yuvish navbatida', 'В очереди на стирку', 'Queued for washing'),
            hint: L('Buyurtmangiz navbatda — tez orada yuviladi.', 'Заказ в очереди — скоро постираем.', 'Your order is queued — it will be washed soon.'),
          };
    case OrderLifecycleStatus.WASHING:
      // Joyida — ish mijozning uyida, «sexda yuvilmoqda» yolg'on.
      if (onSite) {
        return {
          emoji: '💧',
          title: L('Ish bajarilmoqda', 'Идёт работа', 'Work in progress'),
          hint: L('Yuvuvchi manzilingizda ishlamoqda.', 'Мойщик работает у вас.', 'The washer is working at your address.'),
        };
      }
      return {
        emoji: '💧',
        title: L('Hozir yuvilmoqda', 'Сейчас стирается', 'Being washed now'),
        hint: L('Buyurtmangiz yuvilmoqda.', 'Ваш заказ стирается в цехе.', 'Your order is being washed at the workshop.'),
      };
    case OrderLifecycleStatus.WASHED:
      return {
        emoji: '✨',
        title: L('Yuvildi', 'Постирано', 'Washed'),
        hint: L('Keyingi qadam — quritish va qadoqlash.', 'Дальше — сушка и упаковка.', 'Next: drying and packing.'),
      };
    case OrderLifecycleStatus.PACKAGING:
      return {
        emoji: '🎀',
        title: L('Qadoqlanmoqda', 'Упаковывается', 'Being packed'),
        hint: L('Buyurtmangiz qadoqlanmoqda — tez orada tayyor bo‘ladi.', 'Заказ упаковывают — скоро будет готов.', 'Your order is being packed — it will be ready soon.'),
      };
    case OrderLifecycleStatus.PACKAGED:
      return {
        emoji: '✅',
        title: L('Tayyor', 'Готово', 'Ready'),
        hint: L('Yetkazish yoki olib ketish rejalashtiriladi.', 'Согласуем доставку или самовывоз.', 'We will arrange delivery or pickup.'),
      };
    case OrderLifecycleStatus.PENDING_STORAGE:
      return {
        emoji: '📦',
        title: L('Saqlashga qo‘yilmoqda', 'Передаётся на хранение', 'Moving to storage'),
        hint: L('Buyurtmangiz vaqtincha saqlash joyiga joylashtirilmoqda.', 'Заказ размещают на временное хранение.', 'Your order is being placed in temporary storage.'),
      };
    case OrderLifecycleStatus.IN_STORAGE:
      return {
        emoji: '🏢',
        title: L('Saqlashda', 'На хранении', 'In storage'),
        hint: L('Buyurtmangiz saqlanmoqda — so‘raganingizda yetkazamiz.', 'Заказ хранится — доставим, когда скажете.', 'Your order is stored — we will deliver when you ask.'),
      };
    case OrderLifecycleStatus.READY_FOR_DELIVERY:
      return {
        emoji: '📅',
        title: L('Yetkazish rejalashtirilgan', 'Доставка запланирована', 'Delivery scheduled'),
        hint: L('Kelishilgan vaqtda buyurtmangizni sizga yetkazib beramiz.', 'Доставим заказ в согласованное время.', 'We will deliver your order at the agreed time.'),
      };
    case OrderLifecycleStatus.OUT_FOR_DELIVERY:
      return {
        emoji: '🛵',
        title: L('Yetkazib berilmoqda', 'Доставляется', 'Out for delivery'),
        hint: L('Haydovchi buyurtmangizni sizga yetkazib bermoqda.', 'Водитель везёт ваш заказ.', 'The driver is delivering your order.'),
      };
    case OrderLifecycleStatus.COMPLETED:
      return onSite
        ? {
            emoji: '🎉',
            title: L('Ish yakunlandi', 'Работа завершена', 'Work completed'),
            hint: L('Rahmat! Xizmatimizdan foydalanganingiz uchun.', 'Спасибо, что выбрали нас!'),
          }
        : {
            emoji: '🎉',
            title: L('Topshirildi', 'Передано', 'Delivered'),
            hint: L('Buyurtmangiz sizga topshirildi. Rahmat!', 'Заказ передан вам. Спасибо!'),
          };
    case OrderLifecycleStatus.CANCELLED:
      return {
        emoji: '🚫',
        title: L('Bekor qilingan', 'Отменён', 'Cancelled'),
        hint: L('Bu buyurtma bekor qilingan. Savol bo‘lsa, biz bilan bog‘laning.', 'Этот заказ отменён. Если есть вопросы — свяжитесь с нами.', 'This order was cancelled. If you have questions, contact us.'),
      };
    default:
      return {
        emoji: '📦',
        title: L('Buyurtma jarayonda', 'Заказ в работе', 'Order in progress'),
        hint: L('Holat yangilanmoqda.', 'Статус обновляется.', 'Status is updating.'),
      };
  }
}

/**
 * Mijozga holat — BUYURTMANING O'ZIDAN (bosqichlar ro'yxati va rasm bilan
 * bir qoida, `customerStages` / `customerStageScene`). Holat kodi bitta
 * `in_transit` ostida ikki xil narsani yashiradi: haydovchi hali yo'lda va
 * gilam allaqachon mashinada. Ilgari karta sarlavhasi «Buyurtmangiz
 * olinmoqda» deb turar, ichkaridagi bosqich esa «Olib ketildi» derdi.
 */
export function customerOrderStatus(order: {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
  pickupInVanAt?: Date | null;
  deliveryEnRouteAt?: Date | null;
  deliveryMode?: string | null;
  cancelledAt?: Date | null;
}): CustomerStatusView {
  const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
  // Bekor qilingan — QACHON (sarlavha «Bekor qilingan» ni takrorlamaydi).
  if (order.status === OrderLifecycleStatus.CANCELLED && order.cancelledAt) {
    const when = formatBusinessDate(order.cancelledAt);
    return {
      emoji: '🚫',
      title: L('Bekor qilingan', 'Отменён', 'Cancelled'),
      hint: L(
        `${when} da bekor qilindi. Savol bo‘lsa, biz bilan bog‘laning.`,
        `Отменён ${when}. Если есть вопросы — свяжитесь с нами.`,
        `Cancelled on ${when}. If you have questions, contact us.`,
      ),
    };
  }
  // O'zi olib ketadigan mijozga «yetkazib beramiz» yolg'on.
  if (
    !onSite &&
    order.deliveryMode === OrderLogisticsMode.CUSTOMER &&
    order.status === OrderLifecycleStatus.READY_FOR_DELIVERY
  ) {
    return {
      emoji: '✅',
      title: L('Olib ketishga tayyor', 'Готов к выдаче', 'Ready for pickup'),
      hint: L('Buyurtmangizni bizdan olib ketishingiz mumkin.', 'Заказ можно забрать в цехе.', 'You can collect your order at the workshop.'),
    };
  }
  if (!onSite && order.status === OrderLifecycleStatus.IN_TRANSIT) {
    return order.pickupInVanAt
      ? {
          emoji: '🚚',
          title: L('Olib ketildi', 'Забрали', 'Picked up'),
          // Mijozga muhimi — buyum qabul qilindi; mashina va sex — ichki tafsilot.
          hint: L('Buyumlaringizni qabul qilib oldik.', 'Мы приняли ваши вещи.', 'We have received your items.'),
        }
      : {
          emoji: '🚚',
          title: L('Haydovchi yo‘lda', 'Водитель в пути', 'Driver on the way'),
          hint: L('Haydovchi buyurtmangizni olish uchun manzilingizga yo‘lda.', 'Водитель едет к вам за заказом.', 'The driver is on the way to pick up your order.'),
        };
  }
  if (!onSite && order.status === OrderLifecycleStatus.OUT_FOR_DELIVERY && !order.deliveryEnRouteAt) {
    return {
      emoji: '🚚',
      title: L('Mashinaga yuklandi', 'Загружен в машину', 'Loaded into the van'),
      hint: L('Haydovchi tez orada sizga yo‘lga chiqadi.', 'Водитель скоро выедет к вам.', 'The driver will head to you soon.'),
    };
  }
  return customerFacingStatus(order.status, order.fulfillmentMode, order.pickupMode);
}

/**
 * Buyumlar hali yozilmagan — NIMA kutilayotgani holatga qarab (bot va
 * Kabinet bitta matn). Ilgari hamma joyda «olingach o'lcham va narx chiqadi»
 * edi: bekor qilingan buyurtmada ham, joyida yuvishda ham (u yerda hech kim
 * buyumni «olmaydi»), mijoz o'zi olib keladiganda ham. Bekor qilinganda —
 * `null`: bo'lim umuman ko'rsatilmaydi.
 */
export function customerItemsEmptyText(order: {
  status: string;
  fulfillmentMode?: string | null;
  pickupMode?: string | null;
}): string | null {
  if (order.status === OrderLifecycleStatus.CANCELLED) return null;
  if (order.fulfillmentMode === OrderFulfillmentMode.ON_SITE) {
    return L(
      'Usta kelgach buyumlarni o‘lchab, ro‘yxatga kiritadi — narx shu yerda chiqadi.',
      'Мойщик на месте измерит изделия и внесёт их — цена появится здесь.',
      'The washer will measure the items on site — the price will appear here.',
    );
  }
  if (order.pickupMode === OrderLogisticsMode.CUSTOMER) {
    return L(
      'Buyumlarni bizga olib kelganingizda o‘lchab, ro‘yxatga kiritamiz — narx shu yerda chiqadi.',
      'Когда вы привезёте изделия в цех, мы их измерим — цена появится здесь.',
      'We will measure the items when you bring them to the workshop — the price will appear here.',
    );
  }
  return L(
    'Haydovchi buyumlarni olganda ro‘yxatga kiritadi — o‘lcham va narx shu yerda chiqadi.',
    'Водитель внесёт изделия при заборе — размеры и цена появятся здесь.',
    'The driver will list the items at pickup — sizes and price will appear here.',
  );
}

export function formatSom(value: string | number | null | undefined): string {
  const n = Math.round(Number(value ?? 0) || 0);
  return `${formatMoneyAmount(n)} ${L('so‘m', 'сум', 'UZS')}`;
}

function formatMoneyAmount(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Birlik narxi: «11 000 so‘m/m²». */
export function formatUnitRate(
  price: number,
  unitType?: string | null,
): string {
  const som = L('so‘m', 'сум', 'UZS');
  const suffix =
    unitType === ServiceUnitType.SQ_METER
      ? `${som}/${L('m²', 'м²', 'm²')}`
      : unitType === ServiceUnitType.KG
        ? `${som}/${L('kg', 'кг', 'kg')}`
        : unitType === ServiceUnitType.PIECE
          ? `${som}/${L('dona', 'шт', 'pc')}`
          : som;
  return `${formatMoneyAmount(price)} ${suffix}`;
}

/** Xodimlar uchun qisqa holat (ichki bot). */
export function statusLabel(status: string): string {
  return ORDER_STATUS_LABEL[status] ?? status;
}

function formatMeasure(item: OrderItem): string {
  const unit = item.service?.unitType;
  if (unit === ServiceUnitType.SQ_METER) {
    const w = item.width != null ? Number(item.width) : null;
    const l = item.length != null ? Number(item.length) : null;
    const area = item.area != null ? Number(item.area) : null;
    if (w != null && l != null && Number.isFinite(w) && Number.isFinite(l)) {
      const areaPart =
        area != null && Number.isFinite(area) ? ` (${trimNum(area)} ${L('m²', 'м²', 'm²')})` : '';
      return `${trimNum(w)}×${trimNum(l)} ${L('m', 'м', 'm')}${areaPart}`;
    }
    if (area != null && Number.isFinite(area)) return `${trimNum(area)} ${L('m²', 'м²', 'm²')}`;
    return L('o‘lcham kutilmoqda', 'ожидает замера', 'awaiting measurement');
  }
  if (unit === ServiceUnitType.KG) {
    const kg = item.area != null ? Number(item.area) : null;
    if (kg != null && Number.isFinite(kg)) return `${trimNum(kg)} ${L('kg', 'кг', 'kg')}`;
    return L('vazn kutilmoqda', 'ожидает взвешивания', 'awaiting weighing');
  }
  if (unit === ServiceUnitType.PIECE) {
    return `${Math.max(1, item.quantity ?? 1)} ${L('dona', 'шт', 'pc')}`;
  }
  return '—';
}

function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function priceParts(order: Order, item: OrderItem) {
  if (!item.service) return null;
  return itemPriceParts(
    item,
    item.service,
    order.servicePriceOverrides,
    item.serviceId,
    order,
    order.addonPricing,
  );
}

/** Buyum qatori summasi; alohida hisoblangan ishlar `customerWorkLines` da. */
function itemLineTotal(order: Order, item: OrderItem): number {
  return priceParts(order, item)?.washTotal ?? 0;
}

/**
 * O'z qatorida turadigan ishlar — bot cheki va Kabinet. «Yuvish narxining
 * ichida» hisobida bo'sh: u yerda ish narxi buyum narxining o'zida.
 */
export function customerWorkLines(
  order: Order,
): { label: string; sum: number }[] {
  const rows = (order.items ?? [])
    .filter((i) => i.service && !isTerminalItemStatus(i.itemStatus))
    .map((i) => ({
      unitType: i.service.unitType,
      works: priceParts(order, i)?.works ?? [],
    }));
  const lang = getAppLocale() === 'en' ? 'en' : getBotLocale();
  const unit = {
    [ServiceUnitType.SQ_METER]: L('m²', 'м²', 'm²'),
    [ServiceUnitType.KG]: L('kg', 'кг', 'kg'),
    [ServiceUnitType.PIECE]: L('dona', 'шт', 'pc'),
  };
  return mergeWorkLines(rows).map((w) => ({
    label: `${localizedAddonName(w.name, lang)}, ${trimNum(w.measure)} ${unit[w.unitType]} × ${formatSom(w.price)}`,
    sum: w.total,
  }));
}

/** Katalog yoki kelishilgan birlik narxi — o‘lcham bo‘lmasa ham. */
function itemUnitRate(order: Order, item: OrderItem): string | null {
  if (!item.service) return null;
  const price = priceParts(order, item)?.washPrice ?? 0;
  if (!Number.isFinite(price) || price <= 0) return null;
  return formatUnitRate(price, item.service.unitType);
}

export function formatBusinessDate(
  d: Date | string | null | undefined,
): string | null {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  // Server UTC bo‘lsa ham Tashkent (UTC+5) — bildirishnomalar bilan bir xil.
  if (getAppLocale() === 'en') return enBusinessDateTimeLabel(dt);
  if (getBotLocale() === 'ru') return ruBusinessDateTimeLabel(dt);
  return businessDateTimeLabel(dt);
}

/**
 * Kelishilgan vaqt ORALIG'I mijoz tilida: «Ertaga, kun davomida»,
 * «Bugun, 14:00–17:00». Yetkazish/olib ketish vaqtini mijozga aytadigan
 * HAR joy shuni ishlatadi — aks holda «kun davomida» deyilgan mijozga
 * «Ertaga 00:00» yozilardi.
 */
export function formatOrderWindow(
  order: Parameters<typeof orderWindow>[0],
  leg: 'pickup' | 'delivery',
): string | null {
  return timeWindowLabel(
    orderWindow(order, leg),
    getAppLocale() === 'en' ? 'en' : getBotLocale() === 'ru' ? 'ru' : 'uz',
  );
}

const RU_MONTHS = [
  'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

/** `businessDateTimeLabel` ning ruscha aksi (Toshkent vaqti). */
function ruBusinessDateTimeLabel(date: Date, now: Date = new Date()): string {
  const local = new Date(date.getTime() + 5 * 60 * 60_000);
  const time = `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
  const target = businessDayKeyOf(date);
  if (target === businessDayKeyOf(now)) return `Сегодня ${time}`;
  if (target === businessDayKeyOf(new Date(now.getTime() + 86_400_000))) {
    return `Завтра ${time}`;
  }
  return `${local.getUTCDate()} ${RU_MONTHS[local.getUTCMonth()]} ${time}`;
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Kabinetning inglizcha ko'rinishi uchun (Toshkent vaqti). */
function enBusinessDateTimeLabel(date: Date, now: Date = new Date()): string {
  const local = new Date(date.getTime() + 5 * 60 * 60_000);
  const time = `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
  const target = businessDayKeyOf(date);
  if (target === businessDayKeyOf(now)) return `Today ${time}`;
  if (target === businessDayKeyOf(new Date(now.getTime() + 86_400_000))) return `Tomorrow ${time}`;
  return `${EN_MONTHS[local.getUTCMonth()]} ${local.getUTCDate()} ${time}`;
}

/** «Yorliq: qiymat» — qalinsiz (karta ichidagi ikkinchi darajali qator). */
function row(label: string, value: string): string {
  return `${esc(label)}: ${esc(value)}`;
}

/**
 * Yopilgan buyurtmada reja emas, HAQIQIY yetkazilgan vaqt.
 * Aks holda «Ertaga» deb o‘tib ketgan reja ko‘rinib qolardi.
 * Bot ham, Mini App ham shu bitta qarordan o‘qiydi.
 */
export function customerScheduleFact(
  order: Order,
): readonly [string, string] | null {
  const completed = order.status === OrderLifecycleStatus.COMPLETED;
  const deliveredAt = formatBusinessDate(order.deliveredAt);
  const deliveryAt = formatOrderWindow(order, 'delivery');
  const promisedAt = formatBusinessDate(order.promisedAt);
  const visitAt = formatBusinessDate(order.onSiteScheduledAt);
  const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;

  // «Topshirilgan» — o'zi olib ketgan mijozga ham to'g'ri («yetkazilgan» emas).
  if (completed && deliveredAt) {
    return [L('Topshirilgan vaqt', 'Передано', 'Delivered at'), deliveredAt];
  }
  // Yopilgan, lekin deliveredAt yo‘q — eskirgan reja «Ertaga» deb yolg‘on.
  if (completed) return null;

  if (onSite && visitAt) return [L('Tashrif vaqti', 'Время визита', 'Visit time'), visitAt];
  // Gilam hali mijozda — keyingi voqea OLIB KETISH: kelishilgan vaqt
  // (oraliq, mijoz aytgandek). Ilgari bu yerda hech narsa chiqmasdi.
  const pickupAt =
    !onSite &&
    order.pickupMode !== OrderLogisticsMode.CUSTOMER &&
    !order.pickedUpAt &&
    !order.pickupInVanAt
      ? formatOrderWindow(order, 'pickup')
      : null;
  if (pickupAt) return [L('Olib ketish vaqti', 'Время забора', 'Pickup time'), pickupAt];
  if (deliveryAt) return [L('Yetkazish vaqti', 'Время доставки', 'Delivery time'), deliveryAt];
  // «Tayyor bo'lish muddati» — mijoz uchun javob: qachon tayyor. Gilam
  // allaqachon TAYYOR bo'lsa (`ready_at`) o'tgan sana «Tayyor bo'ladi»
  // bo'lib turmasin — holat qatorining o'zi «tayyor» deydi.
  if (promisedAt && !order.readyAt) {
    return [L('Tayyor bo‘ladi', 'Будет готов', 'Ready by'), promisedAt];
  }
  return null;
}

/**
 * `customerScheduleFact` ko'rsatgan vaqt o'tib ketganmi — tartibi bilan BIR
 * (tashrif → olib ketish → yetkazish → tayyor muddati). Kartadagi matn
 * o'zgarmaydi, faqat AI bilishi kerak: «17-dekabr tayyor bo'ladi» 25-dekabrda
 * aytilgan (jonli sinov, 2026-12-25).
 */
export function customerScheduleLate(order: Order, now = new Date()): boolean {
  if (order.status === OrderLifecycleStatus.COMPLETED) return false;
  const past = (d: Date | null | undefined) =>
    !!d && new Date(d).getTime() < now.getTime();
  const onSite = order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
  if (onSite && order.onSiteScheduledAt) return past(order.onSiteScheduledAt);
  const deadline = (leg: 'pickup' | 'delivery') =>
    windowDeadline(orderWindow(order, leg));
  const pickup =
    !onSite &&
    order.pickupMode !== OrderLogisticsMode.CUSTOMER &&
    !order.pickedUpAt &&
    !order.pickupInVanAt
      ? deadline('pickup')
      : null;
  if (pickup) return past(pickup);
  const delivery = deadline('delivery');
  if (delivery) return past(delivery);
  return !order.readyAt && past(order.promisedAt);
}

function scheduleLine(order: Order): string | null {
  const f = customerScheduleFact(order);
  return f ? fact(f[0], f[1]) : null;
}

export type CustomerItemView = {
  name: string;
  /** Buyum turi — Kabinetdagi rasm shundan (nomdan taxmin emas). */
  kind?: string | null;
  /** «2×3 m (6 m²)», «o‘lcham kutilmoqda». */
  measure: string;
  /** Birlik narxi: «11 000 so‘m/m²». */
  rate: string | null;
  /** Qator summasi; chiqib ketgan buyumda ham (chizilgan holda ko‘rsatiladi). */
  sum: number;
  /** Chiqib ketgan buyum — hisobga kirmaydi. */
  terminal: 'cancelled' | 'lost' | null;
  /** Kabinet guruhlashi uchun xom qiymatlar (bot ishlatmaydi). */
  unit?: 'm2' | 'kg' | 'pc' | null;
  /** m² / kg / dona soni; o'lchanmagan bo'lsa `null`. */
  amount?: number | null;
  /** «3×4 m» (maydonsiz) — faqat eni va bo'yi bo'lsa. */
  size?: string | null;
};

/** Buyum qatori — bot kartasi va Mini App bir xil hisobdan. */
export function customerItemView(order: Order, item: OrderItem): CustomerItemView {
  return {
    // Mijozga BUYUM nomi («Gilam»), xizmat nomi emas — chek va Kabinet.
    name: item.service
      ? localizedService(item.service, getAppLocale() === 'en' ? 'en' : getBotLocale()).itemName
      : L('Xizmat', 'Услуга', 'Service'),
    kind: item.service ? serviceItemKind(item.service) : null,
    measure: formatMeasure(item),
    rate: itemUnitRate(order, item),
    sum: itemLineTotal(order, item),
    terminal: isTerminalItemStatus(item.itemStatus)
      ? item.itemStatus === OrderLifecycleStatus.CANCELLED
        ? 'cancelled'
        : 'lost'
      : null,
    ...itemAmount(item),
  };
}

/** Raqamli o'lcham — Kabinetda bir xil xizmat buyumlari jami (m², kg, dona) bilan. */
function itemAmount(item: OrderItem): Pick<CustomerItemView, 'unit' | 'amount' | 'size'> {
  const unit = item.service?.unitType;
  const num = (v: unknown) => (v != null && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  if (unit === ServiceUnitType.SQ_METER) {
    const w = num(item.width);
    const l = num(item.length);
    return {
      unit: 'm2',
      amount: num(item.area),
      size: w != null && l != null ? `${trimNum(w)}×${trimNum(l)} ${L('m', 'м', 'm')}` : null,
    };
  }
  if (unit === ServiceUnitType.KG) return { unit: 'kg', amount: num(item.area), size: null };
  if (unit === ServiceUnitType.PIECE) return { unit: 'pc', amount: Math.max(1, item.quantity ?? 1), size: null };
  return { unit: null, amount: null, size: null };
}

/**
 * MIJOZ ko'radigan hisob — bot cheki, Mini App va yopilish xabari shu
 * bitta qoidadan.
 *
 * Mijoz uchun chegirma va kechish bir narsa: «kamroq to'layman». Shuning
 * uchun ular BITTA «Chegirma» bo'lib chiqadi va «Yakuniy summa» barcha
 * ayirmalardan KEYIN turadi. Ilgari «Kechish» qatori «Yakuniy summa»dan
 * yuqorida turib, unga kirmas edi (200 − 20 − 10 ≠ 180) va «Списано»
 * mijozga «qarz hisobdan chiqarildi» deb o'qilardi. Xodim interfeysida
 * ikkalasi ALOHIDA qoladi — hisobot, javobgarlik va rahbar tasdig'i uchun.
 *
 * Kutilayotgan kechish hisobga olingan bo'lishi uchun buyurtma avval
 * `withPendingWaivers` dan o'tgan bo'lsin.
 */
export function customerTotals(
  order: Pick<Order, 'subtotalAmount' | 'totalAmount' | 'paidAmount' | 'waivedAmount'>,
): { subtotal: number; final: number; discount: number; paid: number; remaining: number } {
  const subtotal = Number(order.subtotalAmount) || 0;
  const total = Number(order.totalAmount) || 0;
  const paid = Number(order.paidAmount) || 0;
  const waived = Number(order.waivedAmount) || 0;
  const final = Math.max(0, total - waived);
  return {
    subtotal,
    final,
    discount: subtotal > 0.5 ? Math.max(0, subtotal - final) : 0,
    paid,
    remaining: Math.max(0, final - paid),
  };
}

/**
 * Chegirma MANBASI bilan: foizli, summali va keyin berilgan kechish (mijozga
 * «Qo'shimcha chegirma» — «kechish» ichki so'z). Yig'indisi `customerTotals`
 * dagi chegirmaga teng; manbani ajratib bo'lmasa bitta qator qoladi.
 * Chek, bot va kabinet shu bilan bir xil gapiradi.
 */
export type CustomerDiscountLine =
  /** `washOnly` — ishlar alohida hisoblangan, foiz faqat yuvishdan. */
  | { kind: 'percent'; percent: number; amount: number; washOnly?: boolean }
  | { kind: 'amount'; amount: number }
  | { kind: 'extra'; amount: number }
  /** Mijoz bonusidan to'langan qism (`orders.bonus_amount`). */
  | { kind: 'bonus'; amount: number };

export function customerDiscountLines(
  order: Pick<
    Order,
    | 'subtotalAmount'
    | 'totalAmount'
    | 'paidAmount'
    | 'waivedAmount'
    | 'discountType'
    | 'discountPercent'
    | 'discountValue'
  > &
    Partial<
      Pick<
        Order,
        'promoDiscountAmount' | 'bonusAmount' | 'addonPricing' | 'addonsAmount'
      >
    >,
): CustomerDiscountLine[] {
  // Bonus — oxirgi qator: qolgan qatorlar bonussiz summadan chiqariladi,
  // aks holda aksiya qatori bilan yig'indi mos kelmasdi.
  const bonus = Math.round(Number(order.bonusAmount) || 0);
  if (bonus >= 1) {
    const before = {
      ...order,
      totalAmount: String((Number(order.totalAmount) || 0) + bonus),
      bonusAmount: '0',
    };
    return [...customerDiscountLines(before), { kind: 'bonus', amount: bonus }];
  }
  const totals = customerTotals(order);
  if (totals.discount < 0.5) return [];
  // Aksiya qo'llangan — qo'lda chegirma QO'LLANMAGAN (qo'shilmaydi, kattasi:
  // `computeOrderTotals`). Uning foiz/summa maydonlari bazada turgani bilan
  // chekka chiqsa, yig'indi yolg'on bo'lardi. Aksiya oddiy «Chegirma» qatori.
  const promo = Math.round(Number(order.promoDiscountAmount) || 0);
  if (promo >= 1) {
    const extra = Math.round(Number(order.waivedAmount) || 0);
    const lines: CustomerDiscountLine[] = [{ kind: 'amount', amount: promo }];
    if (extra >= 1) lines.push({ kind: 'extra', amount: extra });
    return lines;
  }
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const percentBase = orderDiscountBase(order);
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    totals.subtotal,
    percent,
    amount,
    percentBase,
  );
  // Kechish va summa bazada ANIQ — ular o'zgarmaydi; yaxlitlash farqini foizli
  // qator oladi (kassada «1 838» yozilgan kechish chekda «1 837» bo'lmasin).
  const extra = Math.round(Number(order.waivedAmount) || 0);
  const fixed = Math.round(amountDeduction);
  const byPercent = Math.round(totals.discount) - extra - fixed;
  if (byPercent < -0.5 || (percentDeduction < 0.5 && Math.abs(byPercent) >= 1)) {
    // Manbalar yig'indisi mos kelmadi (eski yozuv) — bitta qator, yolg'on bo'lmasin.
    return [{ kind: 'amount', amount: Math.round(totals.discount) }];
  }
  const lines: CustomerDiscountLine[] = [];
  if (percentDeduction >= 0.5 && byPercent >= 1) {
    lines.push({
      kind: 'percent',
      percent,
      amount: byPercent,
      ...(percentBase < totals.subtotal - 0.5 ? { washOnly: true } : {}),
    });
  }
  if (fixed >= 1) lines.push({ kind: 'amount', amount: fixed });
  if (extra >= 1) lines.push({ kind: 'extra', amount: extra });
  return lines;
}

function agreedRules(order: Order): ServicePriceRule[] {
  // Qoida (shartli bo'lishi mumkin) — eski buyurtmada faqat amaldagi narx bor.
  return order.servicePriceRules ?? order.servicePriceOverrides ?? [];
}

function hasAgreedTerms(order: Order): boolean {
  const { percent, amount } = resolveOrderDiscountInputs(order);
  if (percent > 0 || amount > 0) return true;
  return agreedRules(order).length > 0;
}

const UNIT_SHORT: Record<string, string> = {
  [ServiceUnitType.SQ_METER]: 'm²',
  [ServiceUnitType.KG]: 'kg',
  [ServiceUnitType.PIECE]: 'dona',
};

/**
 * O‘lcham hali yo‘q, lekin yaratishda kelishilgan chegirma / narx bor.
 * Yakuniy summa 0 bo‘lsa ham shartlar yashirilmasin. Shartli narx
 * («50 m² dan») shartining o'zi bilan aytiladi — mijoz nimaga kelishganini
 * bilsin.
 */
function agreedTermRows(order: Order): string[] {
  const rows: string[] = [];
  const { percent, amount } = resolveOrderDiscountInputs(order);
  if (percent > 0) rows.push(row(L('Chegirma', 'Скидка'), `${trimNum(percent)}%`));
  if (amount > 0) rows.push(row(L('Chegirma', 'Скидка'), formatSom(amount)));

  const serviceById = new Map(
    (order.items ?? [])
      .filter((item) => item.service)
      .map((item) => [item.serviceId, item.service]),
  );
  for (const rule of agreedRules(order)) {
    if (!rule.serviceId) continue;
    const agreed = Number(rule.unitPrice);
    if (!Number.isFinite(agreed) || agreed <= 0) continue;
    const service = serviceById.get(rule.serviceId);
    const name = service?.name ?? L('Kelishilgan narx', 'Договорная цена');
    const threshold = ruleThreshold(rule);
    const condition =
      threshold > 0
        ? L(
            `, ${trimNum(threshold)} ${UNIT_SHORT[service?.unitType ?? ''] ?? ''} dan`.trimEnd(),
            `, от ${trimNum(threshold)} ${UNIT_SHORT[service?.unitType ?? ''] ?? ''}`.trimEnd(),
          )
        : '';
    rows.push(
      row(
        `${name} (${L('kelishilgan', 'договорная')}${condition})`,
        formatUnitRate(agreed, service?.unitType),
      ),
    );
  }
  return rows;
}

/**
 * «Hisob» bloki: karta + izoh. Ochiq buyurtmaning qoldig'i QARZ emas —
 * buyum topshirilganda to'lanadi («Hisobim» dagi qoida bilan bir xil);
 * «Qarz» faqat yopilgan buyurtmada.
 */
function billingBlock(order: Order): string[] {
  const subtotal = Number(order.subtotalAmount) || 0;
  const total = Number(order.totalAmount) || 0;
  const paid = Number(order.paidAmount) || 0;
  const waived = Number(order.waivedAmount) || 0;
  // Web bilan bir xil: qoldiq = jami − to‘langan − kechish.
  const remaining = Math.max(0, total - paid - waived);
  const completed = order.status === OrderLifecycleStatus.COMPLETED;
  const { percent, amount } = resolveOrderDiscountInputs(order);
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );
  const head = `<b>${esc(L('Hisob', 'Расчёт'))}</b>`;

  // O‘lcham yo‘q → jami 0, lekin chegirma/narx kelishilgan bo‘lishi mumkin.
  if (subtotal < 0.5 && total < 0.5) {
    const rows = hasAgreedTerms(order) ? agreedTermRows(order) : [];
    if (paid > 0.5) {
      rows.push(fact(L('To‘langan (avans)', 'Оплачено (аванс)'), formatSom(paid)));
    }
    return [
      head,
      ...(hasAgreedTerms(order)
        ? [
            muted(
              L(
                'Kelishilgan shartlar — yakuniy summa o‘lchovdan keyin:',
                'Согласованные условия — итог после замера:',
              ),
            ),
          ]
        : [
            muted(
              L(
                'Narx hali hisoblanmagan — buyumlar o‘lchangach chiqadi.',
                'Цена ещё не рассчитана — появится после замера.',
              ),
            ),
          ]),
      card(rows),
    ];
  }

  // Chegirma MANBASI bilan (`customerDiscountLines`): foiz, summa, qo'shimcha.
  // «Yakuniy summa» barcha ayirmalardan KEYIN — chek yuqoridan pastga mos.
  const t = customerTotals(order);
  const rows: string[] = [];
  const discounts = customerDiscountLines(order);
  if (discounts.length > 0) {
    rows.push(row(L('Xizmatlar jami', 'Итого за услуги'), formatSom(subtotal)));
    for (const d of discounts) {
      const label =
        d.kind === 'percent'
          ? `${L('Chegirma', 'Скидка')} (${trimNum(d.percent)}%${d.washOnly ? L(', yuvishdan', ', со стирки') : ''})`
          : d.kind === 'extra'
            ? L('Qo‘shimcha chegirma', 'Дополнительная скидка')
            : d.kind === 'bonus'
              ? L('Bonusdan', 'Бонусами')
              : L('Chegirma', 'Скидка');
      rows.push(row(label, `−${formatSom(d.amount)}`));
    }
  }
  rows.push(fact(L('Yakuniy summa', 'Итоговая сумма'), formatSom(t.final)));
  rows.push(row(L('To‘langan', 'Оплачено'), formatSom(paid)));

  const out = [head];
  if (remaining > 0.5) {
    if (completed) {
      rows.push(fact(L('Qarz', 'Долг'), formatSom(remaining)));
      // Kun bo'yicha kelishiladi — soatsiz; yorliq yopilish xabari bilan bir xil.
      const debtDue = formatBusinessDay(order.customer?.debtDueAt);
      if (debtDue) rows.push(fact(L('To‘lash muddati', 'Срок оплаты'), debtDue));
      out.push(
        card(rows),
        muted(
          L(
            'Iltimos, qarzingizni muddatidan kechiktirmay to‘lang — ishonchingiz uchun rahmat.',
            'Пожалуйста, оплатите долг в срок — спасибо за доверие.',
          ),
        ),
      );
    } else {
      rows.push(fact(L('To‘lanadi', 'К оплате'), formatSom(remaining)));
      out.push(
        card(rows),
        muted(
          L(
            'Buyumlar topshirilganda to‘lanadi.',
            'Оплата при получении изделий.',
          ),
        ),
      );
    }
  } else {
    out.push(card(rows));
    if (total > 0.5) {
      out.push(`✅ ${esc(L('To‘lov to‘liq qilingan', 'Оплачено полностью'))}`);
    }
  }
  return out;
}

/** Ro‘yxat qatori — mijoz tilida. */
export function formatOrderListLine(order: Order): string {
  const st = customerOrderStatus(order);
  const total = customerTotals(order).final;
  const money = total > 0.5 ? `, ${formatSom(total)}` : '';
  return `№ ${order.orderNumber}: ${st.title}${money}`;
}

/** Inline tugma matni (64 belgi). */
export function formatCustomerOrderButton(order: Order): string {
  const st = customerOrderStatus(order);
  return `№ ${order.orderNumber}: ${st.title}`.slice(0, 64);
}

const WASHED_OR_LATER: string[] = [
  OrderLifecycleStatus.WASHED,
  OrderLifecycleStatus.PACKAGING,
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.PENDING_STORAGE,
];

/**
 * Mijoz uchun to‘liq buyurtma kartasi: holat → muddat → buyumlar (karta)
 * → hisob (karta). Emoji faqat sarlavha va holatda.
 */
export function formatCustomerOrderDetail(order: Order): string {
  const items = [...(order.items ?? [])].sort((a, b) =>
    a.shortId.localeCompare(b.shortId),
  );
  const live = items.filter((i) => !isTerminalItemStatus(i.itemStatus));
  const st = customerOrderStatus(order);

  const lines: string[] = [
    head(`${L('Buyurtma', 'Заказ')} № ${order.orderNumber}`),
  ];

  const flags: string[] = [];
  if (order.isUrgent) {
    flags.push(muted(L('Shoshilinch — birinchi navbatda', 'Срочно — в первую очередь')));
  }
  if (order.orderType === OrderType.EXPRESS) {
    flags.push(muted(L('Tezkor xizmat', 'Срочная услуга')));
  }
  if (flags.length) lines.push(...flags);

  lines.push('', `${st.emoji} <b>${esc(st.title)}</b>`, muted(st.hint));
  const schedule = scheduleLine(order);
  if (schedule) lines.push(schedule);

  const done = live.filter((i) => WASHED_OR_LATER.includes(i.itemStatus)).length;
  lines.push(
    '',
    live.length > 1
      ? `<b>${esc(L('Buyumlar', 'Изделия'))}</b> (${esc(L(`${done}/${live.length} yuvildi`, `постирано ${done}/${live.length}`))})`
      : `<b>${esc(L('Buyumlar', 'Изделия'))}</b>`,
  );

  const cancelled = order.status === OrderLifecycleStatus.CANCELLED;
  // Bekor qilingan, buyumsiz buyurtmada «Buyumlar» va «Hisob» ma'nosiz.
  if (cancelled && items.length === 0) {
    lines.pop();
    lines.pop();
    return lines.join('\n');
  }
  if (items.length === 0) {
    lines.push(muted(customerItemsEmptyText(order) ?? ''));
  } else {
    lines.push(
      card(
        items.map((item) => {
          const name = item.service?.name ?? L('Xizmat', 'Услуга', 'Service');
          const measure = formatMeasure(item);
          if (isTerminalItemStatus(item.itemStatus)) {
            const why =
              item.itemStatus === OrderLifecycleStatus.CANCELLED
                ? L('bekor qilingan', 'отменено')
                : L('hisobga kirmaydi', 'не учитывается');
            return `<s>${esc(`${name} — ${measure}`)}</s> (${esc(why)})`;
          }
          const rate = itemUnitRate(order, item);
          const sum = itemLineTotal(order, item);
          // Ikki qator: nom va SUMMA (ko'z shunga qaraydi), ostida isboti —
          // o'lcham va narx. Bitta qatorda telefonda summa uzilib ketardi.
          const head =
            sum > 0.5
              ? `${esc(name)} — <b>${esc(formatSom(sum))}</b>`
              : esc(name);
          // «×» faqat o'lcham RAQAM bo'lganda: «o'lcham kutilmoqda × narx»
          // ma'nosiz — u yerda shunchaki narx ko'rsatiladi.
          const sep = /\d/.test(measure) ? ' × ' : ', ';
          return `${head}\n<i>${esc(`${measure}${rate ? `${sep}${rate}` : ''}`)}</i>`;
        }),
      ),
    );
    const works = customerWorkLines(order);
    if (works.length) {
      lines.push(card(works.map((w) => row(w.label, formatSom(w.sum)))));
    }
  }

  if (!cancelled) lines.push('', ...billingBlock(order));
  return lines.join('\n');
}

const UZ_MONTHS_FULL = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];
const RU_MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

/**
 * KUN (soatsiz) — qarz to'lash muddati kabi sanalar uchun: «20-oktabr
 * (ertaga)» / «20 октября (завтра)». Soat ko'rsatilmaydi: muddat kun
 * bo'yicha kelishiladi, `formatBusinessDate` esa «Ertaga 05:00» berardi.
 */
export function formatBusinessDay(
  d: Date | string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return null;
  const local = new Date(dt.getTime() + 5 * 60 * 60_000);
  const day = local.getUTCDate();
  const month = local.getUTCMonth();
  const base = L(
    `${day}-${UZ_MONTHS_FULL[month]}`,
    `${day} ${RU_MONTHS_GEN[month]}`,
    `${EN_MONTHS[month]} ${day}`,
  );
  const target = businessDayKeyOf(dt);
  if (target === businessDayKeyOf(now)) return `${base} (${L('bugun', 'сегодня', 'today')})`;
  if (target === businessDayKeyOf(new Date(now.getTime() + 86_400_000))) {
    return `${base} (${L('ertaga', 'завтра', 'tomorrow')})`;
  }
  return base;
}
