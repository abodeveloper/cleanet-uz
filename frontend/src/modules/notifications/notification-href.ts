/**
 * Bildirishnoma bosilganda qayerga o'tish.
 * Backend `data.url` yuboradi; eski yozuvlarda orderId/customerId zaxira.
 */
export function resolveNotificationHref(
  data:
    | {
        url?: unknown;
        orderId?: unknown;
        customerId?: unknown;
      }
    | null
    | undefined,
): string | null {
  if (!data) return null;

  const url = typeof data.url === 'string' ? data.url.trim() : '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;

  if (typeof data.orderId === 'string' && data.orderId) {
    return `/orders/${data.orderId}`;
  }
  if (typeof data.customerId === 'string' && data.customerId) {
    return `/customers/${data.customerId}`;
  }

  return null;
}

/**
 * Bildirishnoma bosilganda AI yordamchiga beriladigan savol (`data.ask`).
 * Ertalabki tahlil xabari sahifaga emas, AI yordamchiga olib boradi —
 * u yerda tekshiruv tafsilotlari va sabablari bilan ochiladi.
 */
export type NotificationAssistantAsk = 'health';

export function notificationAssistantAsk(
  data: Record<string, unknown> | null | undefined,
): NotificationAssistantAsk | null {
  return data?.ask === 'health' ? 'health' : null;
}

/** Savol matni — foydalanuvchi tilida (`assistant.healthPrompt`). */
export const ASSISTANT_ASK_PROMPT_KEY: Record<NotificationAssistantAsk, string> = {
  health: 'assistant.healthPrompt',
};
