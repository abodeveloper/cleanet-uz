import { createHash } from 'crypto';

/**
 * Click Merchant API (v2) — webhook o‘rniga holatni so‘rash.
 * Auth: `merchant_user_id:sha1(timestamp + secret_key)`.
 *
 * @see https://docs.click.uz / Merchant API
 */

export type ClickMerchantPaymentStatus = {
  /** Click to‘lov id (click_trans_id). */
  paymentId: string | null;
  /** 2 = muvaffaqiyatli; -1 = bekor; boshqa = jarayonda / noma’lum. */
  status: number | null;
  raw: unknown;
};

export function buildClickMerchantAuthHeader(input: {
  merchantUserId: string;
  secretKey: string;
  timestamp?: number;
}): { auth: string; timestamp: number } {
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const digest = createHash('sha1')
    .update(`${timestamp}${input.secretKey}`)
    .digest('hex');
  return {
    auth: `${input.merchantUserId}:${digest}`,
    timestamp,
  };
}

/**
 * `merchant_trans_id` bo‘yicha holat.
 *
 * Bu — havolada yuborilgan QISQA kalit (`encodeClickTransParam`), bizdagi
 * UUID emas: Click parametrni 30 belgiga kesib saqlaydi, ya'ni UUID bilan
 * so‘ralsa hech qachon topilmasdi.
 *
 * Tarmoq/HTTP xatosida `null` — chaqiruvchi «noma’lum» deb qoladi.
 */
export async function fetchClickPaymentStatusByMerchantTransId(input: {
  merchantUserId: string;
  secretKey: string;
  merchantTransId: string;
  fetchImpl?: typeof fetch;
}): Promise<ClickMerchantPaymentStatus | null> {
  const fetchFn = input.fetchImpl ?? fetch;
  const { auth, timestamp } = buildClickMerchantAuthHeader({
    merchantUserId: input.merchantUserId,
    secretKey: input.secretKey,
  });
  const url =
    `https://api.click.uz/v2/merchant/payment/status_by_mti/` +
    encodeURIComponent(input.merchantTransId);

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Auth: auth,
        Timestamp: String(timestamp),
      },
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as Record<string, unknown>;
    const statusRaw = raw.status ?? raw.payment_status;
    const status =
      typeof statusRaw === 'number'
        ? statusRaw
        : typeof statusRaw === 'string' && statusRaw.trim()
          ? Number(statusRaw)
          : null;
    const paymentIdRaw =
      raw.payment_id ?? raw.click_trans_id ?? raw.click_paydoc_id;
    return {
      paymentId:
        paymentIdRaw != null && String(paymentIdRaw).trim()
          ? String(paymentIdRaw)
          : null,
      status: Number.isFinite(status) ? (status as number) : null,
      raw,
    };
  } catch {
    return null;
  }
}

/** Click Merchant: 2 = paid. */
export function isClickMerchantPaid(status: number | null): boolean {
  return status === 2;
}

/** Click Merchant: -1 / 3 / 4 odatda bekor / xato. */
export function isClickMerchantFailed(status: number | null): boolean {
  return status === -1 || status === 3 || status === 4;
}
