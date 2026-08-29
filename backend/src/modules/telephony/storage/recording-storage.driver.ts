import type { Readable } from 'node:stream';

export type ByteRange = { start: number; end: number };

/**
 * Yozuvlar qayerda saqlanishi — diskda, S3'da yoki boshqa joyda.
 *
 * Nega interfeys: bitta serverda disk yetadi, lekin ilova bir nechta nusxada
 * ishlay boshlaganda umumiy saqlagich kerak bo'ladi. O'shanda faqat shu
 * interfeysning yangi implementatsiyasi yoziladi — servis, controller va
 * tozalash vazifasi tegilmaydi.
 *
 * `key` — saqlagich ichidagi nisbiy yo'l, masalan `<company_id>/<call_id>.mp3`.
 */
export interface RecordingStorageDriver {
  readonly kind: string;

  /** Oqimni saqlaydi va yozilgan hajmni qaytaradi. */
  save(key: string, stream: Readable): Promise<{ size: number }>;

  /** Fayl hajmi. Yo'q bo'lsa `null`. */
  stat(key: string): Promise<{ size: number } | null>;

  /** O'qish oqimi. `range` berilsa — faqat o'sha bo'lak. */
  createReadStream(key: string, range?: ByteRange): Readable;

  remove(key: string): Promise<void>;

  /**
   * Ixtiyoriy: saqlagich o'zi vaqtinchalik havola bera olsa (S3 presigned URL).
   * Shunda audio fayl bizning server orqali oqmaydi — trafik to'g'ridan-to'g'ri
   * saqlagichdan boradi. Disk uchun `null`, chunki disk tashqaridan ochilmaydi.
   */
  createSignedUrl?(key: string, ttlSeconds: number): Promise<string | null>;
}

/** Saqlagich turini `.env` dan tanlash uchun. */
export const RECORDING_STORAGE_DRIVER = Symbol('RECORDING_STORAGE_DRIVER');
