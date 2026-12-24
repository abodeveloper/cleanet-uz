import type { TgMediaKind } from './telegram-media';
import type { TgMessage } from './telegram.types';

/** Telegram bot 20 MB dan katta faylni bermaydi (`getFile`). */
export const TG_FILE_MAX = 20 * 1024 * 1024;

/** Yozishma qatoridagi media — fayl EMAS, Telegram'dagi `file_id` si. */
export type ChatMedia = {
  kind: TgMediaKind;
  fileId: string;
  mime: string | null;
  name: string | null;
  /** 20 MB dan katta — Telegram'ning o'zida ko'riladi. */
  tooBig?: boolean;
};

type TgFile = {
  file_id?: string;
  mime_type?: string;
  file_size?: number;
  file_name?: string;
};

const file = (v: unknown): TgFile | null =>
  v && typeof v === 'object' && typeof (v as TgFile).file_id === 'string'
    ? (v as TgFile)
    : null;

/**
 * Xabardagi fayl belgisi. Fayl Cleanet'ga SAQLANMAYDI: operator ochganda
 * Telegram'dan olinadi (`TelegramChatService.media`). Shuning uchun saqlash
 * joyi, muddat va migratsiya kerak emas (2026-11-30 da shu sabab bilan
 * qoldirilgan edi).
 */
export function chatMediaOf(m: TgMessage): ChatMedia | null {
  const photos = (m.photo ?? []).map(file).filter((f): f is TgFile => !!f);
  // Telegram bir rasmning bir nechta o'lchamini beradi — oxirgisi eng tiniq.
  const photo = photos[photos.length - 1] ?? null;
  const found: [TgMediaKind, TgFile | null][] = [
    ['voice', file(m.voice) ?? file(m.audio)],
    ['photo', photo],
    ['video', file(m.video) ?? file(m.video_note)],
    ['document', file(m.document)],
  ];
  const hit = found.find(([, f]) => f);
  if (!hit?.[1]?.file_id) return null;
  const [kind, f] = hit;
  return {
    kind,
    fileId: f!.file_id!,
    mime: f!.mime_type?.slice(0, 100) ?? null,
    name: f!.file_name?.slice(0, 150) ?? null,
    ...((f!.file_size ?? 0) > TG_FILE_MAX ? { tooBig: true } : {}),
  };
}

/** `TelegramChatMessage.extra` dan — shakli buzilgan bo'lsa `null`. */
export function mediaOfExtra(
  extra: Record<string, unknown> | null,
): ChatMedia | null {
  const m = extra?.media as ChatMedia | undefined;
  return m && typeof m.fileId === 'string' && typeof m.kind === 'string'
    ? m
    : null;
}

/**
 * Brauzerga beriladigan tur — faqat xavfsizlari. Mijoz yuborgan «html» yoki
 * «svg» sayt nomidan ochilib, skript ishlatmasin: qolgani yuklab olinadi.
 */
export function mediaHeaders(m: ChatMedia): {
  type: string;
  disposition: string;
} {
  const mime = (m.mime ?? '').split(';')[0].trim().toLowerCase();
  const inline =
    m.kind === 'photo'
      ? 'image/jpeg'
      : m.kind === 'voice'
        ? /^audio\/(ogg|mpeg|mp4|aac|wav|webm)$/.test(mime)
          ? mime
          : 'audio/ogg'
        : m.kind === 'video'
          ? /^video\/(mp4|webm|quicktime)$/.test(mime)
            ? mime
            : 'video/mp4'
          : /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(mime)
            ? mime
            : null;
  const name = encodeURIComponent(m.name ?? `mijoz-${m.kind}`);
  return inline
    ? { type: inline, disposition: `inline; filename*=UTF-8''${name}` }
    : {
        type: 'application/octet-stream',
        disposition: `attachment; filename*=UTF-8''${name}`,
      };
}
