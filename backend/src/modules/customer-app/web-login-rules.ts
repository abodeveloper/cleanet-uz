/**
 * Kabinetga brauzerdan SMS kod bilan kirish — sof qoidalar (servis va
 * testlar ulashadi). Raqamlar xodim OTP (`AuthOtpService`) bilan bir xil
 * tartibda, kunlik va korxona chegarasi esa qat'iyroq: kod so'rash ochiq
 * endpoint, SMS esa korxona hisobidan.
 */
import { createHash, randomInt } from 'crypto';

export const CODE_DIGITS = 4;
export const CODE_TTL_MS = 5 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
/** Shu raqamga keyingi kod — undan oldin emas. */
export const CODE_COOLDOWN_MS = 60_000;
/** Bitta raqamga sutkada ko'pi bilan shuncha kod (kirish + oila birga). */
export const CODE_PHONE_DAILY_MAX = 5;
/**
 * Korxonaga sutkada ko'pi bilan shuncha kirish SMS'i — begona odam raqam
 * terib bildirishnomalar bilan umumiy oylik chegarani yeb qo'ymasin.
 */
export const CODE_COMPANY_DAILY_SMS_MAX = 50;
/** Bitta mijoz sutkada ko'pi bilan shuncha oila kodi so'raydi (boshqa raqamlarga SMS). */
export const FAMILY_REQUESTER_DAILY_MAX = 5;
/** Brauzer sessiyasi — har kirish pullik SMS, shuning uchun uzoq. */
export const SESSION_TTL_DAYS = 60;
/** Oxirgi faollik shundan tez-tez yozilmaydi (har so'rovda UPDATE bo'lmasin). */
export const SESSION_TOUCH_MS = 60 * 60_000;

/** Kriptografik tasodif (`crypto.randomInt`) — kod taxmin qilinmasin. */
export function generateCode(): string {
  const min = 10 ** (CODE_DIGITS - 1);
  return String(randomInt(min, 10 ** CODE_DIGITS));
}

/** Kod qatorga bog'lab xeshlanadi — bir xil kod ikki qatorda bir xil xesh bermaydi. */
export function hashCode(rowSalt: string, code: string): string {
  return createHash('sha256').update(`${rowSalt}:${code.trim()}`).digest('hex');
}

export function isCodeShape(code: string | null | undefined): boolean {
  return new RegExp(`^\\d{${CODE_DIGITS}}$`).test((code ?? '').trim());
}

/** Kod yuborilgan raqam ekranda: «+998 90 *** ** 67». */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length < 9) return phone;
  const local = d.slice(-9);
  return `+998 ${local.slice(0, 2)} *** ** ${local.slice(7)}`;
}

export type CodeRequestBlock =
  | { reason: 'cooldown'; waitSeconds: number }
  | { reason: 'phone_daily'; waitSeconds: number }
  | null;

/**
 * Sutkalik chegara (oxirgi 24 soat, kalendar kuni EMAS) qachon ochiladi —
 * soniyalarda. Mijozga «ertaga» emas, aniq vaqt aytiladi: «ertaga» degan
 * xabar ertalab soat 9 da yolg'on edi (egasi, 2026-12-02).
 */
export function dailyUnlockSeconds(
  times: readonly Date[],
  max: number,
  now: Date,
): number {
  const inDay = times
    .map((d) => d.getTime())
    .filter((t) => now.getTime() - t < 86_400_000)
    .sort((a, b) => a - b);
  if (inDay.length < max) return 0;
  const frees = inDay[inDay.length - max] + 86_400_000;
  return Math.max(1, Math.ceil((frees - now.getTime()) / 1000));
}

/**
 * Shu raqamga hozir kod so'rash mumkinmi. `recent` — shu korxonada shu
 * raqamga oxirgi sutkadagi kodlar vaqti (har qanday maqsad).
 */
export function codeRequestBlock(
  recent: readonly Date[],
  now: Date,
): CodeRequestBlock {
  const latest = recent.reduce<number>((m, d) => Math.max(m, d.getTime()), 0);
  const since = now.getTime() - latest;
  if (latest && since < CODE_COOLDOWN_MS) {
    return {
      reason: 'cooldown',
      waitSeconds: Math.max(1, Math.ceil((CODE_COOLDOWN_MS - since) / 1000)),
    };
  }
  const wait = dailyUnlockSeconds(recent, CODE_PHONE_DAILY_MAX, now);
  if (wait > 0) return { reason: 'phone_daily', waitSeconds: wait };
  return null;
}

/** Brauzer sessiyasining qurilma nomi — User-Agent'dan qisqa. */
export function deviceNameFromUa(ua: string | null | undefined): string | null {
  const s = (ua ?? '').trim();
  if (!s) return null;
  const os = /iPhone|iPad/.test(s)
    ? 'iPhone'
    : /Android/.test(s)
      ? 'Android'
      : /Windows/.test(s)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(s)
          ? 'Mac'
          : null;
  const browser = /Edg\//.test(s)
    ? 'Edge'
    : /YaBrowser/.test(s)
      ? 'Yandex'
      : /Chrome\//.test(s)
        ? 'Chrome'
        : /Firefox\//.test(s)
          ? 'Firefox'
          : /Safari\//.test(s)
            ? 'Safari'
            : null;
  const name = [browser, os].filter(Boolean).join(' · ');
  return name ? name.slice(0, 120) : s.slice(0, 120);
}
