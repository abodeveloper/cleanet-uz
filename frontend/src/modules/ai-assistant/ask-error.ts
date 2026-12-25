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
  /** AI xizmati to'xtagan (hisobda pul yo'q, kalit rad etildi) — Cleanet jamoasi tuzatadi. */
  | 'paused'
  /** Serverdagi kutilmagan xato (5xx). */
  | 'server'
  /** Boshqa — server matni ko'rsatiladi. */
  | 'generic';

/** AI chegarasi tafsiloti (server `AI_LIMIT` bilan yuboradi). */
export type AskLimitInfo = {
  reason: 'role_off' | 'user_daily' | 'company_monthly';
  limit: number | null;
  used: number;
  /** `role` — rahbar lavozim bo'yicha qo'ygan, `platform` — Cleanet tarifi. */
  scope: 'role' | 'platform' | null;
  isOwner: boolean;
};

export type AskErrorView = {
  kind: AskErrorKind;
  /** `limit` turida — nima, kim qo'ygan, kimga murojaat. */
  limitInfo?: AskLimitInfo;
  /** «Qayta urinish» foyda beradimi (chegara va o'chiq AI — yo'q). */
  retryable: boolean;
  /** Server aytgan aniq sabab — faqat foydali bo'lsa (chegara, kalit). */
  detail?: string;
};

export function classifyAskError(input: {
  status?: number;
  code?: string;
  message?: string;
  /** Server javobidagi qo'shimcha maydonlar. */
  details?: Record<string, unknown>;
}): AskErrorView | 'stopped' {
  const { status = 0, code, message, details = {} } = input;
  const detail = message?.trim() || undefined;
  if (code === 'CLIENT_STOPPED') return 'stopped';
  if (code === 'AI_LIMIT') {
    const reason = details.reason;
    const limitInfo: AskLimitInfo | undefined =
      reason === 'role_off' || reason === 'user_daily' || reason === 'company_monthly'
        ? {
            reason,
            limit: typeof details.limit === 'number' ? details.limit : null,
            used: typeof details.used === 'number' ? details.used : 0,
            scope:
              details.scope === 'role' || details.scope === 'platform' ? details.scope : null,
            isOwner: details.isOwner === true,
          }
        : undefined;
    return { kind: 'limit', retryable: false, detail, ...(limitInfo ? { limitInfo } : {}) };
  }
  if (code === 'AI_DISABLED') return { kind: 'disabled', retryable: false };
  if (code === 'AI_OWN_KEY_FAILED') {
    return { kind: 'ownKey', retryable: false, detail };
  }
  // Cleanet kaliti: qayta urinish foyda bermaydi, super adminga xabar ketgan.
  if (code === 'balance' || code === 'auth' || code === 'model') {
    return { kind: 'paused', retryable: false };
  }
  // Provayder chegarasi 503 bilan keladi — «kutilmagan xato» emas.
  if (code === 'quota') return { kind: 'busy', retryable: true };
  if (code === 'CLIENT_TIMEOUT') return { kind: 'timeout', retryable: true };
  if (code === 'CLIENT_NETWORK' || status === 0) {
    return { kind: 'network', retryable: true };
  }
  if (status === 429) return { kind: 'busy', retryable: true };
  if (status >= 500) return { kind: 'server', retryable: true };
  return { kind: 'generic', retryable: true, detail };
}

/**
 * Chegara xabari — KIM qo'ygani bo'yicha: lavozim chegarasini rahbar
 * oshiradi («rahbaringizga ayting»), tarif chegarasini rahbar oshira olmaydi
 * (xodimga — «ertaga», rahbarga — «Cleanet bilan bog'laning»).
 * `assistant.limit.<key>.title|body` tarjima kaliti.
 */
export function limitMessageKey(info: AskLimitInfo): string {
  if (info.reason === 'role_off') return 'roleOff';
  if (info.reason === 'company_monthly') return 'monthly';
  if (info.scope === 'role') return 'dailyRole';
  return info.isOwner ? 'dailyOwner' : 'dailyPlatform';
}

/** Ekrandagi «Bugun yana N ta savol qoldi» — faqat oxiriga yaqinlashganda. */
export function quotaHint(q: {
  usedToday: number;
  dailyLimit: number | null;
}): { left: number; low: boolean } | null {
  if (q.dailyLimit == null || q.dailyLimit <= 0) return null;
  const left = Math.max(0, q.dailyLimit - q.usedToday);
  // Kichik chegarada (5 ta) ham, kattasida ham — oxirgi 20% yoki 3 ta.
  const near = left <= Math.max(3, Math.ceil(q.dailyLimit * 0.2));
  return near ? { left, low: left <= 1 } : null;
}
