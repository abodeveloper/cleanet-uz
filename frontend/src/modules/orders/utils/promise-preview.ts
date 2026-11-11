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
  /**
   * Sexning ish kalendari (backend `work-calendar.ts`). `null` — korxona
   * kiritmagan: har kun sanaladi. Eski server yubormaydi — `undefined`.
   */
  workCalendar?: { workDays: number[]; holidays: string[] } | null;
};

/** Kun soni ISH kunlari bo'yicha sanaladimi (matn «3 ish kuni» bo'lsin). */
export function countsWorkingDays(rules?: PromiseRules | null): boolean {
  const cal = rules?.workCalendar;
  if (!cal) return false;
  return cal.workDays.length < 7 || cal.holidays.length > 0;
}

/**
 * Qo'lda kiritilgan sana sexning dam olish kuniga tushdimi. TAQIQ EMAS —
 * mijoz bilan bayram kuniga ham kelishish mumkin, eslatma faqat operator
 * buni bilmasdan aytib qo'ymasligi uchun. `value` — `YYYY-MM-DD…`.
 */
export function isPromiseDayOff(
  value: string | null | undefined,
  rules?: PromiseRules | null,
): boolean {
  const cal = rules?.workCalendar;
  const date = value?.slice(0, 10) ?? '';
  if (!cal || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (cal.holidays.includes(date)) return true;
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return !cal.workDays.includes(day === 0 ? 7 : day);
}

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
