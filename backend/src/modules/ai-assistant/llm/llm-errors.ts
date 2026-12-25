import {
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';

/**
 * Provayder chaqiruvi NEGA yiqildi — matndan emas, turdan bilinsin.
 *  - `auth`  — kalit noto'g'ri yoki ruxsat yo'q (yangi kalit kerak);
 *  - `quota` — limit / kvota tugagan yoki to'lov yoqilmagan;
 *  - `model` — model nomi noto'g'ri yoki topilmadi;
 *  - `other` — tarmoq, timeout, bo'sh javob.
 *
 * O'z kalitli korxonada xodim buni tuzata olmaydi — u umumiy xabar oladi,
 * rahbar esa aniq sababni (`ai-assistant.service` → `ownKeyFailure`).
 */
export type LlmFailureReason = 'auth' | 'quota' | 'model' | 'other';

/**
 * Foydalanuvchiga ko'rinadigan AI xatolarining barqaror kodi. Frontend uni
 * `aiErrors.<code>` kaliti bilan tarjima qiladi (UI tili bo'yicha); matn
 * o'zbekcha qoladi (fallback). Kodlar matnga bog'liq emas — shuning uchun
 * matn o'zgarsa tarjima buzilmaydi.
 */
export type AiErrorCode =
  | 'auth'
  | 'quota'
  | 'balance'
  | 'model'
  | 'timeout'
  | 'network'
  | 'empty'
  | 'not_configured'
  | 'voice_not_configured'
  | 'text_too_long'
  | 'audio_missing'
  | 'audio_too_long'
  | 'audio_format';

export class LlmProviderError extends ServiceUnavailableException {
  constructor(
    message: string,
    readonly reason: LlmFailureReason,
    readonly code?: AiErrorCode,
  ) {
    super(message);
  }

  /** Javob tanasiga `code` qo'shiladi — frontend tarjima uchun ishlatadi. */
  override getResponse(): Record<string, unknown> {
    const base = super.getResponse();
    const merged: Record<string, unknown> =
      typeof base === 'object' && base !== null ? { ...base } : {};
    merged.code = this.code ?? this.reason;
    return merged;
  }
}

/**
 * AI modulining boshqa foydalanuvchi xatosi (sozlanmagan, matn/ovoz chegarasi).
 * `code` frontend tarjimasi uchun; status to'g'ri saqlanadi.
 */
export class AiUserError extends HttpException {
  constructor(
    message: string,
    readonly code: AiErrorCode,
    status: HttpStatus = HttpStatus.SERVICE_UNAVAILABLE,
  ) {
    super({ message, code }, status);
  }

  override getResponse(): Record<string, unknown> {
    const base = super.getResponse();
    const merged: Record<string, unknown> =
      typeof base === 'object' && base !== null ? { ...base } : {};
    merged.code = this.code;
    return merged;
  }
}

/**
 * Provayder hisobida PUL tugagan. Sabab `quota` guruhida qoladi, lekin kodi
 * alohida: daqiqalik chegara o'zi ochiladi, bo'sh hisob esa yo'q.
 */
export const EMPTY_BALANCE_MESSAGE =
  'AI yordamchi hozircha savollarga javob bera olmayapti, Cleanet jamoasiga xabar berildi. Oddiy buyruqlar ishlayveradi: eslatma, chiqim, mijoz telefoni.';

export function emptyBalanceError(): LlmProviderError {
  return new LlmProviderError(EMPTY_BALANCE_MESSAGE, 'quota', 'balance');
}

export function isEmptyBalance(err: unknown): boolean {
  return err instanceof LlmProviderError && err.code === 'balance';
}

export function llmFailureReason(err: unknown): LlmFailureReason | null {
  return err instanceof LlmProviderError ? err.reason : null;
}
