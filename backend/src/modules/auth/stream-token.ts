import type { Request } from 'express';

/** Token manzilda (`?token=`) qabul qilinadigan YAGONA yo'l. */
export const STREAM_PATH = '/notifications/stream';

/**
 * EventSource sarlavha yubora olmaydi, shuning uchun jonli oqim tokenni
 * manzilda oladi. Boshqa yo'llarda bu yopiq: manzil server jurnaliga va
 * ulashilgan havolaga tushadi, token esa 7 kun yashaydi.
 */
export function streamQueryToken(req: Request): string | null {
  if (req.method !== 'GET' || req.path !== STREAM_PATH) return null;
  const token = req.query.token;
  return typeof token === 'string' && token ? token : null;
}
