import type { TgMessage } from './telegram.types';

/**
 * Mijoz botga matnsiz MEDIA yubordi (ovozli xabar, rasm, video, fayl).
 * Ilgari bunga «Buni tushuna olmadim» ketardi: xabar suhbatga yozilmas,
 * murojaat ochilmas, operator bilmasdi — gilam rasmini yoki ovozli savolni
 * yuborgan (eng qiziqqan) mijoz izsiz yo'qolardi (audit 2026-11-30).
 * Endi bu — «odam kerak»: suhbatga yoziladi, murojaat ochiladi va
 * operatorga «Operator kerak» belgisi bilan xabar boradi.
 *
 * Ovozli xabar (2026-12-25): AI yoqilgan bo'lsa matnga aylantiriladi va
 * oddiy savoldek javob oladi (`TelegramCustomerBotService.hearVoice`); faqat
 * eshitib bo'lmasa quyidagi yo'lga tushadi.
 *
 * Fayl Cleanet'ga SAQLANMAYDI, lekin operator uni yozishmada ochadi: `file_id`
 * qatorda qoladi va so'ralganda Telegram'dan olinadi (`telegram-media-view.ts`,
 * 2026-12-25; ilgari operatorga «bu yerda ko'rinmaydi» deyilardi).
 * Stiker bu yerda yo'q: u savol emas, «tushunmadim» qolaveradi.
 */
export type TgMediaKind = 'voice' | 'photo' | 'video' | 'document';

export function mediaKindOf(m: TgMessage): TgMediaKind | null {
  if (m.voice || m.audio) return 'voice';
  if (m.photo?.length) return 'photo';
  if (m.video || m.video_note) return 'video';
  if (m.document) return 'document';
  return null;
}

/**
 * Eshitilgan ovoz yozishmada shu belgi bilan turadi: operator bu matn
 * eshitib yozilganini biladi (xato bo'lishi mumkin). AI xotirasiga belgisiz.
 */
const VOICE_MARK = '🎤 ';
export const voiceChatText = (heard: string): string => VOICE_MARK + heard;
export const isVoiceText = (text: string): boolean =>
  text.startsWith(VOICE_MARK);
export const withoutVoiceMark = (text: string): string =>
  text.startsWith(VOICE_MARK) ? text.slice(VOICE_MARK.length) : text;

/** Nega eshitilmadi: `off` — AI o'chiq, `long` — juda uzun, `failed` — qolgani. */
export type VoiceMiss = 'off' | 'long' | 'failed';

const STAFF_TEXT: Record<TgMediaKind, string> = {
  voice: '🎤 Mijoz ovozli xabar yubordi',
  photo: '🖼 Mijoz rasm yubordi',
  video: '🎬 Mijoz video yubordi',
  document: '📎 Mijoz fayl yubordi',
};

/**
 * Yozishmaga tushadigan qator (operator «Murojaatlar» da ko'radi, AI
 * xotirasi ham). Izoh (caption) bo'lsa — qo'shiladi: u mijozning savoli.
 */
export function mediaChatText(
  kind: TgMediaKind,
  caption?: string | null,
): string {
  const note = caption?.trim();
  return note ? `${STAFF_TEXT[kind]}. Izoh: ${note}` : STAFF_TEXT[kind];
}
