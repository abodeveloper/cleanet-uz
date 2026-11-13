import { ServiceUnavailableException } from '@nestjs/common';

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

export class LlmProviderError extends ServiceUnavailableException {
  constructor(
    message: string,
    readonly reason: LlmFailureReason,
  ) {
    super(message);
  }
}

export function llmFailureReason(err: unknown): LlmFailureReason | null {
  return err instanceof LlmProviderError ? err.reason : null;
}
