import { OrderFulfillmentMode, OrderType } from '../enums';
import { COMPANY_TIMINGS, type ResolvedTimings } from '../settings/timing-rules';
import { businessDayAtHour } from './business-time.util';

/**
 * Mijozga beriladigan VA'DA MUDDATI — buyurtma turidan kelib chiqadi.
 *
 * Ilgari `promised_at` faqat operator qo'lda kiritsa to'lardi, ya'ni ko'p
 * buyurtmada bo'sh qolardi va «bugun / kechikkan» hisobi ishlamasdi. Endi
 * standart/tezkor turiga qarab avtomatik hisoblanadi.
 *
 * **Sanoq buyum qo'lga tekkan kundan boshlanadi**, buyurtma yaratilgan kundan
 * emas: telefonda bugun yozib qo'yilgan, haydovchi ertaga olib keladigan
 * buyurtmaning muddati ertadan ketishi kerak.
 *
 * **Joyida yuvish bu qoidadan tashqarida**: u yerda buyurtma turi ham,
 * kun sanog'i ham yo'q — va'da AYNAN tashrif vaqti (`onSiteVisitPromise`).
 *
 * Shu sababli buyum hali olinmagan bo'lsa MUDDAT UMUMAN YO'Q (`null`):
 * haydovchi qachon boradi — oldindan noma'lum, taxminiy sana esa mijozga
 * berilgan soxta va'daga aylanadi (va yetib bormagan buyurtma «kechikkan»
 * bo'lib ko'rinadi). Muddat `picked_up_at` yozilganda paydo bo'ladi.
 */

/** Vaqt kelib tushishi mumkin bo'lgan har xil ko'rinishlarni Date ga keltiradi. */
function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export type PromiseOrderInput = {
  /** Sex oqimidagi tur. Joyida yuvishda NULL — u yerda tur yo'q. */
  orderType?: OrderType | string | null;
  fulfillmentMode?: OrderFulfillmentMode | string | null;
  /**
   * Buyum jismonan qo'lga tekkan vaqt (haydovchi olib keldi yoki mijoz
   * keltirdi). YAGONA sanoq nuqtasi — bo'sh bo'lsa muddat hisoblanmaydi.
   */
  pickedUpAt?: Date | string | null;
  /** Joyida yuvish: tashrif vaqti (u yerda va'da = tashrif). */
  onSiteScheduledAt?: Date | string | null;
};

/**
 * Turga mos kun soni — FAQAT sex oqimida. Tezkor standartdan uzoq
 * bo'lolmaydi: sozlama buzilgan bo'lsa ham (`applyLeadDaysInvariant` ni
 * chetlab o'tgan eski JSON) shu yerda yana bir bor cheklanadi.
 *
 * `null` (joyida yuvish yoki eski yozuv) — standart kun soni. Bu yerga
 * joyida yuvish yetib kelmaydi: `computePromisedAt` uni oldinroq ushlaydi.
 */
export function leadDaysFor(
  orderType: OrderType | string | null | undefined,
  timings: ResolvedTimings,
): number {
  const standard = timings[COMPANY_TIMINGS.STANDARD_LEAD_DAYS];
  if (orderType === OrderType.EXPRESS) {
    return Math.min(timings[COMPANY_TIMINGS.EXPRESS_LEAD_DAYS], standard);
  }
  return standard;
}

/** Buyurtma joyida yuvish (mijoz manzilida) rejimidami. */
export function isOnSiteOrder(order: PromiseOrderInput): boolean {
  return order.fulfillmentMode === OrderFulfillmentMode.ON_SITE;
}

/**
 * JOYIDA YUVISH: va'da = TASHRIF VAQTI, boshqa hech narsa emas.
 *
 * Bu yerda hisob YO'Q — shuning uchun na buyurtma TURI (standart/tezkor,
 * u joyida yuvishda umuman mavjud emas), na kun soni, na `promise_hour`
 * ishtirok etadi. Ish mijozning uyida: yuvuvchi kelgan kuni boshlanadi va
 * o'sha kuni tugaydi, ya'ni mijozga aytiladigan yagona vaqt — tashrif.
 *
 * Ayni sababdan «avtomatik va'da» o'chirgichi (`auto_promise_enabled`) ham
 * bunga taalluqli emas: o'chiriladigan avtomatika yo'q.
 */
export function onSiteVisitPromise(order: PromiseOrderInput): Date | null {
  return toDate(order.onSiteScheduledAt);
}

/**
 * Va'da muddati. `null` — hali muddat YO'Q:
 *  • buyum qo'lga tegmagan (haydovchi qachon boradi — noma'lum);
 *  • joyida yuvishda tashrif rejalashtirilmagan.
 */
export function computePromisedAt(
  order: PromiseOrderInput,
  timings: ResolvedTimings,
): Date | null {
  if (isOnSiteOrder(order)) return onSiteVisitPromise(order);
  const pickedUpAt = toDate(order.pickedUpAt);
  if (!pickedUpAt) return null;
  return businessDayAtHour(
    pickedUpAt,
    leadDaysFor(order.orderType, timings),
    timings[COMPANY_TIMINGS.PROMISE_HOUR],
  );
}
