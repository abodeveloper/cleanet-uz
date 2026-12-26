/** Mijoz yozdi yoki qo'ng'iroq qildi — «Javob yozish». */
const WROTE = new Set([
  'instagram_request',
  'instagram_message',
  'telegram_message',
  'instagram_ai_handoff',
  'bot_ai_handoff',
  'order_request_soon',
  'order_request_late',
]);
/** Murojaat keldi, lekin yozishma emas — «Ochish». */
const CAME = new Set([
  'bot_order_request',
  'missed_call_request',
  'order_request_assigned',
  'order_request_callback',
  'order_request_owed',
  'order_request_slow',
  'order_request_taken',
  'order_request_silent',
  'ai_lead_started',
]);
/** Ro'yxatni yangilaydi, lekin jiringlamaydi: hozir qiladigan ish yo'q. */
const SILENT = new Set(['order_request_taken', 'order_request_silent', 'ai_lead_started']);
/** Bitta suhbat emas (qo'ng'iroq yoki bir nechta mijoz) — «Javob yozish» noto'g'ri bo'lardi. */
const NOT_ONE_CHAT = new Set(['order_request_late_call', 'order_request_late_many', 'order_request_soon_many']);

export type LeadSignal = {
  /** Oynachadagi tugma. */
  action: 'write' | 'open';
  /** Ovoz faqat ishni O'ZI qiladigan odamga: kuzatuvchi rahbarga jiringlamaydi. */
  ring: boolean;
};

/** Murojaatlar bo'yicha xabarmi (boshqasi — `null`). `watch` — kuzatuvchi nusxasi. */
export function leadSignalOf(
  type: string,
  watch: boolean,
  data?: Record<string, unknown> | null,
): LeadSignal | null {
  if (!WROTE.has(type) && !CAME.has(type)) return null;
  // Chati yo'q (faqat raqam qoldirgan) mijozga yozib bo'lmaydi — server aytadi.
  const write = WROTE.has(type) && !data?.noChat && !NOT_ONE_CHAT.has(String(data?.msg));
  return { action: write ? 'write' : 'open', ring: !watch && !SILENT.has(type) };
}

/** `/order-requests?…&id=<murojaat>` havolasidagi murojaat. */
export function leadRequestId(url: unknown): string | null {
  if (typeof url !== 'string' || !url.startsWith('/order-requests?')) return null;
  return new URLSearchParams(url.slice(url.indexOf('?'))).get('id');
}

/** Brauzer yorlig'i: javob kerak bo'lgan mijozlar soni boshqa oynadan ham ko'rinsin. */
export const tabTitle = (count: number) => (count > 0 ? `(${count > 99 ? '99+' : count}) Cleanet` : 'Cleanet');
