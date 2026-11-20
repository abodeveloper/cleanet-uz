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

/** Murojaat manbasidan kanal (murojaatdan ochilgan formada tanlov yo'q). */
export function channelOfRequestSource(source: string): ContactChannel {
  if (source === 'telegram' || source === 'bot_chat') return 'telegram';
  if (source === 'instagram') return 'instagram';
  return 'call';
}
