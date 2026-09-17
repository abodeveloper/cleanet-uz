import { createHash, timingSafeEqual } from 'crypto';

/** Click SHOP API xato kodlari (docs.click.uz). */
export const ClickError = {
  SUCCESS: 0,
  SIGN_CHECK_FAILED: -1,
  INVALID_AMOUNT: -2,
  ACTION_NOT_FOUND: -3,
  ALREADY_PAID: -4,
  USER_NOT_FOUND: -5,
  TRANSACTION_NOT_FOUND: -6,
  UPDATE_FAILED: -7,
  REQUEST_ERROR: -8,
  TRANSACTION_CANCELLED: -9,
} as const;

export type ClickAction = 0 | 1;

export type ClickSignInput = {
  clickTransId: string;
  serviceId: string;
  secretKey: string;
  merchantTransId: string;
  amount: string;
  action: ClickAction;
  signTime: string;
  /** Complete (action=1) da majburiy. */
  merchantPrepareId?: string | number | null;
};

/**
 * Click imzo: MD5(
 *   click_trans_id + service_id + secret_key + merchant_trans_id
 *   + [merchant_prepare_id] + amount + action + sign_time
 * )
 * Prepare da prepare_id YO‘Q; Complete da BOR.
 */
export function buildClickSignString(input: ClickSignInput): string {
  const parts = [
    String(input.clickTransId),
    String(input.serviceId),
    input.secretKey,
    String(input.merchantTransId),
  ];
  if (input.action === 1 && input.merchantPrepareId != null) {
    parts.push(String(input.merchantPrepareId));
  }
  parts.push(String(input.amount), String(input.action), String(input.signTime));
  return createHash('md5').update(parts.join('')).digest('hex');
}

/**
 * Imzoni solishtirish — `timingSafeEqual` bilan.
 * Oddiy `===` birinchi farqli belgida to'xtaydi, ya'ni javob vaqti to'g'ri
 * prefiks uzunligini oshkor qiladi. MD5 hex uchun amaliy xavf kichik, lekin
 * bu imzo PUL o'tkazadigan yagona to'siq — bir qatorlik himoya arzon.
 */
export function verifyClickSign(
  input: ClickSignInput,
  signString: string,
): boolean {
  const expected = buildClickSignString(input);
  const received = String(signString || '').toLowerCase();
  // Uzunlik teng bo'lmasa `timingSafeEqual` otib yuboradi — oldindan kesamiz.
  if (received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

/**
 * `merchant_trans_id` — bizdagi invoice UUID'i.
 *
 * Tekshirmasdan bazaga berilsa Postgres uuid ustunida
 * «invalid input syntax» otadi va webhook Click kutgan xato KODI o'rniga
 * 500 qaytaradi (Click uni «server ishlamayapti» deb o'qiydi).
 */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isInvoiceTransId(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Click `merchant_prepare_id` — hujjatda INT.
 *
 * Ilgari `Date.now()` ishlatilardi (1.7e12) va u int32 ga sig'masdi: bizdagi
 * ustun bigint bo'lgani uchun muammo BIZDA ko'rinmasdi, Click tomonida esa
 * qiymat kesilishi mumkin edi. 2020 yildan beri o'tgan SONIYA ~2.1e8 —
 * int32 ichida va 2088 yilgacha yetadi.
 */
const PREPARE_ID_EPOCH_MS = Date.UTC(2020, 0, 1);

export function nextClickPrepareId(now: Date = new Date()): string {
  const seconds = Math.floor((now.getTime() - PREPARE_ID_EPOCH_MS) / 1000);
  return String(Math.max(seconds, 1));
}

/** my.click.uz to‘lov sahifasi havolasi. */
export function buildClickPaymentUrl(params: {
  serviceId: string;
  merchantId: string;
  amount: number | string;
  merchantTransId: string;
  returnUrl?: string | null;
}): string {
  const q = new URLSearchParams({
    service_id: String(params.serviceId),
    merchant_id: String(params.merchantId),
    amount: Number(params.amount).toFixed(2),
    transaction_param: String(params.merchantTransId),
  });
  if (params.returnUrl?.trim()) {
    q.set('return_url', params.returnUrl.trim());
  }
  return `https://my.click.uz/services/pay?${q.toString()}`;
}

/** Summani Click bilan solishtirish (2 xona). */
export function amountsMatch(
  expected: string | number,
  received: string | number,
): boolean {
  return Number(expected).toFixed(2) === Number(received).toFixed(2);
}
