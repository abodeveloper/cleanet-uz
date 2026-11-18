import type { BotAiOutcome } from './api';

/**
 * AI javob bermaganda mijoz botda AMALDA nimani olgani — «AI suhbatlar»
 * da bot pufagida shu matn kaliti chiziladi (bot shablonlari:
 * `telegram-customer-copy.ts` → `aiUnavailable`, `aiLimit`, `unknown`).
 */
export function fallbackReplyKey(outcome: BotAiOutcome): string | null {
  if (outcome === 'answered') return null;
  if (outcome === 'limit') return 'botConversations.fallback.limit';
  return 'botConversations.fallback.unavailable';
}

/** Mijoz nomi bo'lmasa — mehmon (raqamini ulamagan) va chat oxirgi raqamlari. */
export function guestLabel(chatId: string): string {
  return `…${chatId.slice(-4)}`;
}

/** Texnik sabab kodi («model: …» → `model`) — odam tilidagi izoh kaliti. */
const REASONS = [
  'model',
  'numbers',
  'link',
  'empty',
  'too_long',
  'language',
  'order_text',
  'claim',
  'open_request',
  'config',
  'budget',
  'facts',
  'ai',
] as const;

export function reasonKey(detail: string | null): string | null {
  const code = detail?.split(':')[0]?.trim() ?? '';
  return (REASONS as readonly string[]).includes(code)
    ? `settings.company.customerBot.ai.reasons.${code}`
    : null;
}
