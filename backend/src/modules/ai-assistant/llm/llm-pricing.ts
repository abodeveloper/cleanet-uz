import type { LlmProvider, LlmUsage } from './llm.types';

/** 1 mln token narxi, AQSH dollarida. */
export type LlmPrice = { inputPerM: number; outputPerM: number };

/**
 * Claude — Anthropic'ning rasmiy narxlari (birinchi tomon API). Gemini
 * ATAYLAB yo'q: manbalarda narx bir-biriga zid va tez o'zgaradi, kodga
 * qotirilgan noto'g'ri narx limitni yolg'on qilardi. Gemini narxini super
 * admin sozlamada kiritadi; asosiy provayder narxi kiritilsa — jadvaldan USTUN
 * (faqat o'sha provayder modellari uchun, `priceFor`).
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

/**
 * Platformaning narx sozlamasi. Bitta umumiy narx HAMMA modelga qo'llanmaydi:
 * Claude asosiy bo'lganda ham ovozni Gemini matnga aylantiradi, va u Claude
 * narxi bilan hisoblanib sarf yolg'on chiqardi.
 *  - `main` — asosiy provayder (`provider`) modellari narxi;
 *  - `gemini` — Gemini narxi (ovoz, korxonaning o'z Gemini kaliti), faqat
 *    asosiy provayder Gemini BO'LMAGANDA kerak — aks holda `main` uni qamraydi.
 */
export type LlmPriceSettings = {
  provider: LlmProvider;
  main: LlmPrice | null;
  gemini: LlmPrice | null;
};

/** Model qaysi provayderniki — nomidan (fallback modellar ham shu oilada). */
export function modelFamily(model: string): LlmProvider {
  if (/^claude-/i.test(model)) return 'anthropic';
  if (/gemini/i.test(model)) return 'gemini';
  return 'deepinfra';
}

/**
 * Model narxi: o'z oilasining sozlamasi > rasmiy jadval > noma'lum (`null`).
 * Boshqa oilaning narxi HECH QACHON olinmaydi — noma'lum narx «narxsiz»
 * bo'lib ko'rinadi, yolg'on raqam emas.
 */
export function priceFor(
  model: string,
  prices: LlmPriceSettings | null,
): LlmPrice | null {
  const family = modelFamily(model);
  if (prices) {
    if (family === prices.provider && prices.main) return prices.main;
    if (family === 'gemini' && prices.gemini) return prices.gemini;
  }
  const hit =
    family === 'anthropic'
      ? CLAUDE_PRICES.find(([pattern]) => pattern.test(model))
      : family === 'deepinfra'
        ? DEEPINFRA_PRICES.find(([pattern]) => pattern.test(model))
        : undefined;
  return hit ? hit[1] : null;
}

/**
 * Asosiy narx — eski provayder modellariniki. Provayder almashsa u yangi
 * modelga O'TMAYDI (Gemini'ning 0,03 $ narxi Claude'ga qo'llanib, rasmiy
 * 4 $ o'rniga sarf 100 baravar kam chiqardi): eski narx tozalanadi, Gemini
 * bo'lsa — Gemini (ovoz) maydoniga ko'chadi (u yerda bo'sh bo'lsa).
 * Gemini'ga qaytilsa ovoz narxi asosiy narxga ko'chadi.
 */
export function pricesAfterProviderChange(
  prices: { main: LlmPrice | null; gemini: LlmPrice | null },
  before: LlmProvider,
  after: LlmProvider,
): { main: LlmPrice | null; gemini: LlmPrice | null } {
  if (before === after) return prices;
  let gemini = prices.gemini;
  if (before === 'gemini' && !gemini) gemini = prices.main;
  if (after === 'gemini') return { main: gemini, gemini: null };
  return { main: null, gemini };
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
