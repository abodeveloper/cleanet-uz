import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Kabinetdagi «Bonus» QR kodi — xodim (qabulxona, kassa) skanerlab mijozni
 * va uning ochiq buyurtmalarini darhol topadi. Qoida —
 * `docs/agents/orders/bonus.md` «Bonus QR».
 *
 * Kod har `QR_STEP_MS` da almashadi va korxona sirini (HMAC) bilan
 * imzolanadi: skrinshot bir-ikki daqiqadan keyin o'lik, boshqa korxonada
 * o'qilmaydi, mijoz id'sini o'zgartirib boshqa kartani ochib bo'lmaydi.
 * Rad etilgan: doimiy QR (karta raqami) — u rasmga olinib tarqalsa,
 * begona odam o'zini shu mijoz deb ko'rsata olardi.
 */
export const QR_PREFIX = 'CLN-C1';
export const QR_STEP_MS = 60_000;
/** Ekrandagi kod skanergacha eskirib qolmasin: oldingi oyna ham o'tadi. */
const QR_GRACE_STEPS = 1;
const SIG_LENGTH = 16;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sign(
  secret: string,
  companyId: string,
  customerId: string,
  step: number,
): string {
  return createHmac('sha256', `cleanet-customer-qr:${secret}`)
    .update(`${companyId}:${customerId.toLowerCase()}:${step}`)
    .digest('base64url')
    .slice(0, SIG_LENGTH);
}

export function customerQrCode(
  secret: string,
  companyId: string,
  customerId: string,
  now = Date.now(),
): { code: string; expiresAt: Date } {
  const step = Math.floor(now / QR_STEP_MS);
  return {
    code: `${QR_PREFIX}:${customerId}:${step.toString(36)}:${sign(secret, companyId, customerId, step)}`,
    expiresAt: new Date((step + 1) * QR_STEP_MS),
  };
}

export type QrReadResult =
  | { ok: true; customerId: string }
  | { ok: false; reason: 'foreign' | 'expired' };

/**
 * `foreign` — bizning QR emas yoki imzo mos kelmadi (boshqa korxona,
 * qo'lda yasalgan); `expired` — haqiqiy, lekin eskirgan (skrinshot).
 */
export function readCustomerQr(
  secret: string,
  companyId: string,
  raw: string,
  now = Date.now(),
): QrReadResult {
  const parts = raw.trim().split(':');
  if (parts.length !== 4 || parts[0] !== QR_PREFIX) {
    return { ok: false, reason: 'foreign' };
  }
  const [, customerId, stepRaw, sig] = parts;
  const step = parseInt(stepRaw, 36);
  if (!UUID.test(customerId) || !Number.isFinite(step)) {
    return { ok: false, reason: 'foreign' };
  }
  const want = Buffer.from(sign(secret, companyId, customerId, step));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) {
    return { ok: false, reason: 'foreign' };
  }
  const current = Math.floor(now / QR_STEP_MS);
  if (step > current || current - step > QR_GRACE_STEPS) {
    return { ok: false, reason: 'expired' };
  }
  return { ok: true, customerId: customerId.toLowerCase() };
}
