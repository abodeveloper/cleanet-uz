/** Mijoz yozdi yoki qo'ng'iroq qildi — «Javob yozish». */
const WROTE = new Set([
  'instagram_request',
  'instagram_message',
  'telegram_message',
  'instagram_ai_handoff',
  'bot_ai_handoff',
  'order_request_soon',
]);
/** Murojaat keldi, lekin yozishma emas — «Ochish». */
const CAME = new Set([
  'bot_order_request',
  'missed_call_request',
  'order_request_assigned',
  'order_request_callback',
  'order_request_owed',
  'order_request_slow',
]);

export type LeadSignal = {
  /** Oynachadagi tugma. */
  action: 'write' | 'open';
  /** Ovoz faqat ishni O'ZI qiladigan odamga: kuzatuvchi rahbarga jiringlamaydi. */
  ring: boolean;
};

/** Murojaatlar bo'yicha xabarmi (boshqasi — `null`). `watch` — kuzatuvchi nusxasi. */
export function leadSignalOf(type: string, watch: boolean): LeadSignal | null {
  if (!WROTE.has(type) && !CAME.has(type)) return null;
  return { action: WROTE.has(type) ? 'write' : 'open', ring: !watch };
}

/** `/order-requests?…&id=<murojaat>` havolasidagi murojaat. */
export function leadRequestId(url: unknown): string | null {
  if (typeof url !== 'string' || !url.startsWith('/order-requests?')) return null;
  return new URLSearchParams(url.slice(url.indexOf('?'))).get('id');
}

/** Brauzer yorlig'i: javob kerak bo'lgan mijozlar soni boshqa oynadan ham ko'rinsin. */
export const tabTitle = (count: number) => (count > 0 ? `(${count > 99 ? '99+' : count}) Cleanet` : 'Cleanet');
