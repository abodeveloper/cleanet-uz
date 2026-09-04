/**
 * Qabul formasida VA'DA QOIDASI (sana emas!).
 *
 * Aniq sana bu bosqichda MAVJUD EMAS: sanoq buyum qo'lga tekkan kundan
 * ketadi, haydovchi esa qachon borishi oldindan noma'lum. Shuning uchun
 * forma faqat qoidani ko'rsatadi — «3 kun ichida, buyum olingandan boshlab»
 * — sanani esa server buyum olinganda hisoblaydi.
 */
export type PromiseRules = {
  autoPromiseEnabled: boolean;
  standardLeadDays: number;
  expressLeadDays: number;
  promiseHour: number;
};

/** Turga mos kun soni. Tezkor standartdan uzoq bo'lolmaydi (server bilan bir xil). */
export function leadDaysFor(
  orderType: string | null | undefined,
  rules: PromiseRules,
): number {
  return orderType === 'express'
    ? Math.min(rules.expressLeadDays, rules.standardLeadDays)
    : rules.standardLeadDays;
}

/**
 * Ko'rsatiladigan kun soni. `null` — qoida ko'rsatilmaydi: avtomatik va'da
 * o'chirilgan yoki joyida yuvish (u yerda va'da = tashrif vaqti).
 */
export function promiseLeadDays(input: {
  orderType?: string | null;
  fulfillmentMode?: string | null;
  rules?: PromiseRules | null;
}): number | null {
  if (!input.rules?.autoPromiseEnabled) return null;
  if (input.fulfillmentMode === 'on_site') return null;
  return leadDaysFor(input.orderType, input.rules);
}
