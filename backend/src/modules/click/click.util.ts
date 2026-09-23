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

/**
 * Click `merchant_trans_id` ning AMALDAGI chegarasi — **30 belgi**.
 *
 * Hujjatda yozilmagan, lekin production'da o'lchangan: 36 belgilik UUID
 * yuborilganda Click kvitansiyasida `257777d1-f5b3-4b73-aebc-2e131b` (aynan
 * 30) qoldi va Prepare bizga O'SHA kesilgan qiymat bilan keldi. Invoice
 * topilmadi → biz -5 qaytardik → Click tranzaksiyani bekor qilib mijozga
 * «-1907» ko'rsatdi. Ya'ni xato faqat karta tasdiqlangandan KEYIN, pul
 * ushlangan paytda chiqardi.
 */
export const CLICK_TRANS_PARAM_MAX = 30;

/**
 * UUID → qisqa `transaction_param` (base36, eng ko'pi **25 belgi**).
 *
 * Kalit TESKARI o'giriladi, ya'ni bazaga ustun qo'shilmaydi: 128 bit base36 da
 * 25 belgiga sig'adi va chegaradan 5 belgi zaxira qoladi. Chiziqcha ham
 * tushadi — Click parametrni o'z tomonida qanday tozalashi noma'lum.
 */
export function encodeClickTransParam(id: string): string {
  if (!isInvoiceTransId(id)) {
    // Chaqiruvchi har doim entity UUID'ini beradi. Boshqa narsa kelsa
    // jimgina kodlash mumkin emas: teskari o'girish boshqa qiymat berardi.
    throw new Error(`Click transaction_param: UUID kutilgan, keldi: ${id}`);
  }
  return BigInt(`0x${id.replace(/-/g, '')}`).toString(36);
}

/**
 * `merchant_trans_id` → bizdagi UUID.
 *
 * Ikki shakl tushuniladi: yangi qisqa kalit va ESKI to'liq UUID — deploydan
 * oldin ochilgan havola hali brauzerda turgan bo'lishi mumkin. Kesilgan
 * 30 belgilik UUID ataylab TANILMAYDI: undan to'liq qiymatni tiklab
 * bo'lmaydi va taxmin qilish boshqa buyurtmaning pulini yopib qo'yardi.
 */
export function decodeClickTransParam(value: string): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (isInvoiceTransId(raw)) return raw.toLowerCase();

  const key = raw.toLowerCase();
  if (!/^[0-9a-z]{1,25}$/.test(key)) return null;

  let acc = 0n;
  for (const ch of key) {
    acc = acc * 36n + BigInt(parseInt(ch, 36));
  }
  const hex = acc.toString(16).padStart(32, '0');
  // 25 belgi 2^128 dan oshib ketishi mumkin — bunday qiymat bizniki emas.
  if (hex.length !== 32) return null;

  const uuid = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
  return isInvoiceTransId(uuid) ? uuid : null;
}

/** my.click.uz to‘lov sahifasi havolasi. */
export function buildClickPaymentUrl(params: {
  serviceId: string;
  merchantId: string;
  amount: number | string;
  /** Bizdagi invoice/payment UUID'i — havolaga qisqa kalit bo'lib tushadi. */
  merchantTransId: string;
  returnUrl?: string | null;
}): string {
  const transParam = encodeClickTransParam(params.merchantTransId);
  if (transParam.length > CLICK_TRANS_PARAM_MAX) {
    throw new Error(
      `Click transaction_param ${CLICK_TRANS_PARAM_MAX} belgidan uzun: ${transParam.length}`,
    );
  }
  const q = new URLSearchParams({
    service_id: String(params.serviceId),
    merchant_id: String(params.merchantId),
    amount: Number(params.amount).toFixed(2),
    transaction_param: transParam,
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
