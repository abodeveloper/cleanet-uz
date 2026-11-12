import type { LlmUsage } from './llm.types';

/** 1 mln token narxi, AQSH dollarida. */
export type LlmPrice = { inputPerM: number; outputPerM: number };

/**
 * Claude — Anthropic'ning rasmiy narxlari (birinchi tomon API). Gemini
 * ATAYLAB yo'q: manbalarda narx bir-biriga zid va tez o'zgaradi, kodga
 * qotirilgan noto'g'ri narx limitni yolg'on qilardi. Gemini narxini (yoki
 * istalgan modelnikini) super admin sozlamada kiritadi — u jadvaldan USTUN.
 */
const CLAUDE_PRICES: Array<[RegExp, LlmPrice]> = [
  [/^claude-(fable|mythos)-5/, { inputPerM: 10, outputPerM: 50 }],
  [/^claude-opus-5-5/, { inputPerM: 4, outputPerM: 20 }],
  [/^claude-opus-(5|4)/, { inputPerM: 5, outputPerM: 25 }],
  [/^claude-sonnet-5/, { inputPerM: 2, outputPerM: 10 }],
  [/^claude-sonnet-4/, { inputPerM: 3, outputPerM: 15 }],
  [/^claude-haiku-5-5/, { inputPerM: 0.1, outputPerM: 0.5 }],
  [/^claude-haiku-4/, { inputPerM: 1, outputPerM: 5 }],
];

/**
 * DeepInfra dagi mashhur modellar (taxminiy ro‘yxat narxi).
 * Aniqroq narx — super admin `ai_price_*_per_m` da.
 */
const DEEPINFRA_PRICES: Array<[RegExp, LlmPrice]> = [
  [/DeepSeek-V4\.1-Flash/i, { inputPerM: 0.14, outputPerM: 0.42 }],
  [/DeepSeek-V4-Flash/i, { inputPerM: 0.06, outputPerM: 0.18 }],
  [/DeepSeek-V4-Pro/i, { inputPerM: 1.3, outputPerM: 2.6 }],
  [/Qwen3\.5-27B/i, { inputPerM: 0.26, outputPerM: 2.6 }],
  [/Qwen3-Next-80B/i, { inputPerM: 0.09, outputPerM: 1.1 }],
  [/Llama-4-Scout/i, { inputPerM: 0.1, outputPerM: 0.3 }],
];

export function priceFor(
  model: string,
  override: LlmPrice | null,
): LlmPrice | null {
  if (override) return override;
  const hit =
    CLAUDE_PRICES.find(([pattern]) => pattern.test(model)) ??
    DEEPINFRA_PRICES.find(([pattern]) => pattern.test(model));
  return hit ? hit[1] : null;
}

/**
 * Taxminiy narx. Kesh o'qish arzonroq, yozish qimmatroq — ular oddiy kirish
 * tokeni sifatida sanaladi (limit uchun yetarli aniqlik). Narx noma'lum
 * bo'lsa `null`: «0 $» limitni jimgina o'chirib qo'ygan bo'lardi.
 */
export function estimateCostUsd(
  usage: LlmUsage,
  price: LlmPrice | null,
): number | null {
  if (!price) return null;
  const cost =
    (usage.inputTokens * price.inputPerM +
      usage.outputTokens * price.outputPerM) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
