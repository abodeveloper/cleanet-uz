import type { TgMessage } from './telegram.types';

/**
 * Mijoz botga matnsiz MEDIA yubordi (ovozli xabar, rasm, video, fayl).
 * Ilgari bunga «Buni tushuna olmadim» ketardi: xabar suhbatga yozilmas,
 * murojaat ochilmas, operator bilmasdi — gilam rasmini yoki ovozli savolni
 * yuborgan (eng qiziqqan) mijoz izsiz yo'qolardi (audit 2026-11-30).
 * Endi bu — «odam kerak»: suhbatga yoziladi, murojaat ochiladi va
 * operatorga «Operator kerak» belgisi bilan xabar boradi.
 *
 * Fayl Cleanet'ga YUKLANMAYDI (rad etilgan variant — saqlash, migratsiya va
 * pleyer kerak; alohida ish). Shuning uchun matn operatorga halol aytadi:
 * bu yerda eshitib / ko'rib bo'lmaydi — qo'ng'iroq qilish yoki matn so'rash.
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

const STAFF_TEXT: Record<TgMediaKind, string> = {
  voice: "🎤 Mijoz ovozli xabar yubordi — bu yerda eshitib bo'lmaydi",
  photo: "🖼 Mijoz rasm yubordi — bu yerda ko'rinmaydi",
  video: "🎬 Mijoz video yubordi — bu yerda ko'rinmaydi",
  document: "📎 Mijoz fayl yubordi — bu yerda ochib bo'lmaydi",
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
