/**
 * KANAL — mijoz bu safar QANDAY bog'landi (backend `CONTACT_CHANNELS`,
 * `customer-order-request.entity.ts`). Manba («qayerdan bildi») emas — u
 * mijozda, faqat yangi odamda so'raladi. Standart qiymat YO'Q.
 */
export const CONTACT_CHANNELS = [
  'call',
  'walk_in',
  'telegram',
  'instagram',
  'whatsapp',
  'other',
] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/**
 * Formada TANLANADIGAN kanallar. WhatsApp hozircha kerak emas (rahbar qarori,
 * 2026-11-20) — ro'yxatda qoladi (eski yozuvlar o'qilsin), lekin tanlanmaydi.
 */
export const PICKABLE_CONTACT_CHANNELS = CONTACT_CHANNELS.filter(
  (c) => c !== 'whatsapp',
);

/** Murojaat manbasidan kanal (murojaatdan ochilgan formada tanlov yo'q). */
export function channelOfRequestSource(source: string): ContactChannel {
  if (source === 'telegram' || source === 'bot_chat') return 'telegram';
  if (source === 'instagram') return 'instagram';
  return 'call';
}
