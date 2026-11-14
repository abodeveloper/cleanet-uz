/**
 * AI javobi o'rniga kelgan XATO — turi bo'yicha (ChatGPT/Claude kabi har
 * holatda o'z sarlavhasi va keyingi qadami). Ilgari server matni xom holda
 * bitta qizil qutida chiqar, `AI_LIMIT` / `AI_OWN_KEY_FAILED` kodlari
 * o'qilmas va «Qayta urinish» yo'q edi. Sof — UI yo'q.
 */

export type AskErrorKind =
  /** Kunlik / oylik savol chegarasi — ertaga yoki rahbar oshiradi. */
  | 'limit'
  /** Korxonada AI o'chirilgan. */
  | 'disabled'
  /** Korxonaning o'z AI kaliti ishlamadi. */
  | 'ownKey'
  /** 90 soniyada javob kelmadi. */
  | 'timeout'
  /** Internet / server bilan aloqa uzildi. */
  | 'network'
  /** AI xizmati band (provayder kvotasi, 429). */
  | 'busy'
  /** Serverdagi kutilmagan xato (5xx). */
  | 'server'
  /** Boshqa — server matni ko'rsatiladi. */
  | 'generic';

export type AskErrorView = {
  kind: AskErrorKind;
  /** «Qayta urinish» foyda beradimi (chegara va o'chiq AI — yo'q). */
  retryable: boolean;
  /** Server aytgan aniq sabab — faqat foydali bo'lsa (chegara, kalit). */
  detail?: string;
};

export function classifyAskError(input: {
  status?: number;
  code?: string;
  message?: string;
}): AskErrorView | 'stopped' {
  const { status = 0, code, message } = input;
  const detail = message?.trim() || undefined;
  if (code === 'CLIENT_STOPPED') return 'stopped';
  if (code === 'AI_LIMIT') return { kind: 'limit', retryable: false, detail };
  if (code === 'AI_DISABLED') return { kind: 'disabled', retryable: false };
  if (code === 'AI_OWN_KEY_FAILED') {
    return { kind: 'ownKey', retryable: false, detail };
  }
  if (code === 'CLIENT_TIMEOUT') return { kind: 'timeout', retryable: true };
  if (code === 'CLIENT_NETWORK' || status === 0) {
    return { kind: 'network', retryable: true };
  }
  if (status === 429) return { kind: 'busy', retryable: true };
  if (status >= 500) return { kind: 'server', retryable: true };
  return { kind: 'generic', retryable: true, detail };
}
