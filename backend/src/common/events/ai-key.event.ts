/**
 * Cleanet (platforma) AI kaliti provayderda rad etildi — super adminga signal
 * (`AiUsageService.onPlatformKeyFailed`). Hodisa, chunki xato `LlmClient` da
 * ushlanadi: u AI yordamchi, mijoz boti, Instagram va haftalik xulosaning
 * YAGONA yo'li, lekin xabar yuborish servislariga bog'lanmagan bo'lishi kerak.
 */
export const AI_PLATFORM_KEY_FAILED_EVENT = 'ai.platform_key.failed';
export type AiPlatformKeyFailedEvent = {
  provider: string;
  model: string;
  reason: 'auth' | 'quota' | 'model';
  /** Hisobda pul tugagan — chegaradan farqli, o'zi tiklanmaydi. */
  balance?: true;
};
