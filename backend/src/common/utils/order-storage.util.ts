import { Order } from '../../entities/order.entity';

/**
 * OMBOR IZLARI — buyum javondan JISMONAN olinganda tozalanadi.
 *
 * Ilgari ular yetkazish REJALASHTIRILGANDA o'chirilardi, ya'ni operator
 * mijoz bilan vaqt kelishishi bilan. Lekin gilam o'shanda hali javonda
 * turadi: uni keyinroq sexdagi odam borib oladi. Natijada «Sexdan berish»
 * navbatida buyurtma javon raqamisiz turardi va uni olib kelishi kerak
 * bo'lgan odam qayerdan izlashni bilmasdi.
 *
 * Shuning uchun tozalash faqat ikki nuqtada: sexdan berib yuborilganda
 * (`workshopReleasedAt`) va mijoz o'zi olib ketganda.
 */
export function clearedStorageFields(): Partial<Order> {
  return {
    warehouseLocation: null,
    storedAt: null,
    storageReason: null,
    expectedRetrievalAt: null,
    storedById: null,
  };
}

/**
 * Joy maydoni o'chirilgan korxonada ham «ombordan kelgan»ni eslash.
 *
 * `warehouse_location` sozlamada `off` bo'lsa joy kodi bo'sh qoladi-yu,
 * gilam baribir omborda turadi (`stored_at`). Sexdan berilganda faqat
 * joy kodiga qarasak xotira yo'qolardi va qaytib kelganda odatiy taqdir
 * «qayta yetkazish» bo'lib chiqardi.
 *
 * Belgisi real joy kodi emas — SlotPicker taklifiga tushmasligi kerak
 * (`warehouseOriginSlot` uni filtrlaydi). `*` — sxema harf/raqam
 * kodlaridan tashqarida.
 */
export const WAREHOUSE_ORIGIN_MARKER = '*';

export function isWarehouseOriginMarker(
  value: string | null | undefined,
): boolean {
  return value?.trim() === WAREHOUSE_ORIGIN_MARKER;
}

/** Buyum ombordan chiqqanmi (joy kodi yoki faqat «omborda edi» belgisi). */
export function hasWarehouseOrigin(
  value: string | null | undefined,
): boolean {
  return Boolean(value?.trim());
}

/**
 * Taklif qilinadigan JOY kodi. Marker bo'lsa `null` — odamga «oldingi
 * joy: *» deb yolg'on slot ko'rsatilmasin.
 */
export function warehouseOriginSlot(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed || isWarehouseOriginMarker(trimmed)) return null;
  return trimmed;
}

/**
 * Sexdan berib yuborishda: joyni tozalashdan OLDIN uni eslab qoladi.
 *
 * Buyum qaytib kelsa «qayerdan chiqqan edi?» degan savolga javob kerak —
 * ombordan chiqqan bo'lsa o'sha joy taklif qilinadi («oldingi joyga /
 * yangi joyga»). Xotira faqat BIR qadamga: qabul tasdiqlanganda
 * `clearedStorageOrigin()` bilan tozalanadi, aks holda keyingi safar
 * qadoqlashdan chiqqan buyum ham «ombordan kelgan» bo'lib ko'rinardi.
 *
 * Joy kodi bo'sh, lekin `storedAt` bor bo'lsa ham kelib chiqish
 * saqlanadi (maydon o'chirilgan korxona).
 */
export function releasedStorageFields(order: {
  warehouseLocation: string | null;
  storedAt?: Date | string | null;
}): Partial<Order> {
  const location = order.warehouseLocation?.trim() || null;
  const wasStored = Boolean(location) || Boolean(order.storedAt);
  return {
    ...clearedStorageFields(),
    previousWarehouseLocation: wasStored
      ? (location ?? WAREHOUSE_ORIGIN_MARKER)
      : null,
  };
}

/** Qabul tasdiqlandi — kelib chiqish xotirasi ishlatildi, tozalanadi. */
export function clearedStorageOrigin(): Partial<Order> {
  return { previousWarehouseLocation: null };
}

/**
 * Sexga / omborga QAYTGANDA chiqish (dispatch) izlari tozalanadi.
 *
 * Sexdan berish bayroqlari (`workshopReleasedAt` va dual tasdiq) oldingi
 * REYS uchun edi. Ularni qoldirsak:
 * - keyingi yetkazishda «sexdan berish» o‘tkazib yuboriladi (startDelivery
 *   allaqachon berilgan deb o‘ylaydi);
 * - ombor «Omborda» ro‘yxati `workshopReleasedAt IS NULL` bilan filtrlanadi —
 *   gilam javonda turib, ro‘yxatdan yo‘qoladi.
 *
 * `deliveryScheduledAt` ham eskirgan reja: omborda yotganda u
 * `COALESCE(delivery_scheduled_at, expected_retrieval_at)` orqali muddat
 * sifatida ko‘rinib, yangi taxminni yolg‘onga aylantirardi.
 *
 * `deliveryStopRank` — o'tgan reysdagi o'rin. Qolsa keyingi reysda buyurtma
 * eski «1-o'rin» bilan boshqa buyurtmalardan oldinga chiqib qolardi.
 */
export function clearedOutboundDispatchFields(): Partial<Order> {
  return {
    workshopReleasedAt: null,
    workshopReleasedById: null,
    workshopDispatchStaffAt: null,
    workshopDispatchStaffById: null,
    workshopDispatchDriverAt: null,
    workshopDispatchDriverById: null,
    deliveryEnRouteAt: null,
    deliveryScheduledAt: null,
    deliveryWindowEnd: null,
    deliveryWindowKind: null,
    deliveryStopRank: null,
  };
}
