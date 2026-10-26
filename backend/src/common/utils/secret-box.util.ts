import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

/**
 * Bazadagi maxfiy kalitlarni (AI provayder API kaliti) shifrlash.
 *
 * Ilgari kalit `platform_settings` da ochiq matnda turardi — baza nusxasi
 * (backup, dump) qo'lga tushsa kalit ham ketardi. Endi AES-256-GCM:
 * shifr kaliti BAZADA EMAS, muhitda (`AI_KEYS_SECRET`, bo'lmasa
 * `JWT_SECRET`).
 *
 * Eski ochiq yozuvlar `PREFIX` siz — ular o'qilaveradi va keyingi
 * saqlashda shifrlanadi (alohida ma'lumot migratsiyasi shart emas).
 */
const PREFIX = 'enc:v1:';

function keyFrom(secret: string): Buffer {
  return createHash('sha256').update(`cleanet-secret-box:${secret}`).digest();
}

export function isSealed(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function sealSecret(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, body]).toString('base64');
}

/**
 * Shifrlangan qiymatni ochadi; ochiq (eski) qiymat o'zgarmay qaytadi.
 * Ochib bo'lmasa (shifr kaliti almashgan, qiymat buzilgan) — `null`:
 * chaqiruvchi buni «kalit kiritilmagan» deb ko'radi, xato emas.
 */
export function openSecret(
  value: string | null | undefined,
  secret: string,
): string | null {
  if (!value) return null;
  if (!isSealed(value)) return value;
  try {
    const raw = Buffer.from(value.slice(PREFIX.length), 'base64');
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString(
      'utf8',
    );
  } catch {
    return null;
  }
}
