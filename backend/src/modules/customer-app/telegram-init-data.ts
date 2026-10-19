import { createHmac, timingSafeEqual } from 'node:crypto';

/** `initData` qancha vaqt amal qiladi — eski havola qayta ishlatilmasin. */
export const INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;

export type TelegramWebAppUser = {
  id: string;
  languageCode: string | null;
};

/**
 * Telegram Mini App `initData` imzosini KORXONA botining tokeni bilan
 * tekshiradi (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
 *
 * Mijozning kimligi FAQAT shu yerdan olinadi: imzo bot tokenisiz soxtalab
 * bo'lmaydi, token esa faqat serverda. Boshqa korxona botining `initData` si
 * bu korxonada o'tmaydi — kalit har bot uchun boshqa.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  nowSec: number = Math.floor(Date.now() / 1000),
  maxAgeSec: number = INIT_DATA_MAX_AGE_SEC,
): TelegramWebAppUser | null {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  params.delete('hash');

  const checkString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(checkString).digest();
  const given = Buffer.from(hash, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || nowSec - authDate > maxAgeSec) return null;

  try {
    const user = JSON.parse(params.get('user') ?? 'null') as {
      id?: number;
      language_code?: string;
    } | null;
    if (!user || typeof user.id !== 'number') return null;
    return { id: String(user.id), languageCode: user.language_code ?? null };
  } catch {
    return null;
  }
}
