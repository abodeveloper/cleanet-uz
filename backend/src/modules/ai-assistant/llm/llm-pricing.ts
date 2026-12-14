import type { AiTask } from './ai-tasks';
import type { LlmProvider, LlmUsage } from './llm.types';

/** 1 mln token narxi, AQSH dollarida. */
export type LlmPrice = {
  inputPerM: number;
  outputPerM: number;
  /**
   * Keshdan O'QILGAN kirish tokeni narxi. Yo'q bo'lsa — oddiy kirish
   * narxida (xavfsiz tomonda: sarf kam ko'rinmaydi).
   */
  cachedInputPerM?: number | null;
  /** Keshga YOZILGAN kirish tokeni narxi (faqat Claude). */
  cacheWritePerM?: number | null;
};

/**
 * Claude keshi — Anthropic rasmiy nisbati: o'qish kirish narxining 10%,
 * 5 daqiqalik keshga yozish 1,25 baravar (`cache_control: ephemeral`).
 */
export const CLAUDE_CACHE_READ_RATIO = 0.1;
export const CLAUDE_CACHE_WRITE_RATIO = 1.25;

/** Claude narxiga kesh narxlarini qo'shadi (o'qish berilmagan bo'lsa — rasmiy). */
function withClaudeCache(price: LlmPrice): LlmPrice {
  return {
    ...price,
    cachedInputPerM:
      price.cachedInputPerM ?? price.inputPerM * CLAUDE_CACHE_READ_RATIO,
    cacheWritePerM:
      price.cacheWritePerM ?? price.inputPerM * CLAUDE_CACHE_WRITE_RATIO,
  };
}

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
 * Narx ISHGA bog'langan (`ai-tasks.ts`): har ishning o'z modeli va narxi.
 * Ilgari bitta umumiy narx hamma modelga qo'llanardi va Claude asosiy
 * bo'lganda Gemini'dagi ovoz Claude narxi bilan hisoblanardi.
 *  - `chat`   — suhbat provayderi modellari narxi (bo'sh — rasmiy jadval);
 *  - `embed`  — qidiruv modeli narxi (faqat kirish tokeni);
 *  - `speech` — STT narxi (audio kirish + matn chiqish);
 *  - `tts`    — TTS narxi (belgi kirish; Azure character billing).
 */
export type LlmPriceSettings = {
  chat: { provider: LlmProvider; price: LlmPrice | null };
  embed: { model: string | null; price: LlmPrice | null };
  speech: { model: string | null; price: LlmPrice | null };
  tts: { model: string | null; price: LlmPrice | null };
};

/** Model qaysi provayderniki — nomidan (fallback modellar ham shu oilada). */
export function modelFamily(model: string): LlmProvider {
  if (/^claude-/i.test(model)) return 'anthropic';
  if (/gemini/i.test(model)) return 'gemini';
  return 'deepinfra';
}

function tablePrice(model: string): LlmPrice | null {
  const family = modelFamily(model);
  const hit =
    family === 'anthropic'
      ? CLAUDE_PRICES.find(([pattern]) => pattern.test(model))
      : family === 'deepinfra'
        ? DEEPINFRA_PRICES.find(([pattern]) => pattern.test(model))
        : undefined;
  if (!hit) return null;
  return family === 'anthropic' ? withClaudeCache(hit[1]) : hit[1];
}

/**
 * Shu ish va shu model narxi. Boshqa ishning yoki boshqa modelning narxi
 * HECH QACHON olinmaydi — noma'lum narx «narxsiz» bo'lib ko'rinadi, yolg'on
 * raqam emas.
 *  - chat: suhbat provayderi oilasidagi model → sozlama; aks holda jadval
 *    (korxonaning o'z Claude kaliti ham rasmiy narx bilan ko'rinadi);
 *  - embed / speech: aynan sozlangan model → uning narxi. O'z narxi
 *    kiritilmagan va model suhbat bilan bir provayderda bo'lsa (Gemini) —
 *    suhbat narxi (taxmin, ekranda ochiq aytiladi).
 */
export function priceFor(
  task: AiTask,
  model: string,
  prices: LlmPriceSettings | null,
): LlmPrice | null {
  if (task === 'chat') {
    if (prices?.chat.price && modelFamily(model) === prices.chat.provider) {
      return modelFamily(model) === 'anthropic'
        ? withClaudeCache(prices.chat.price)
        : prices.chat.price;
    }
    return tablePrice(model);
  }
  if (task === 'tts') {
    const own = prices?.tts;
    if (own?.price && (!own.model || own.model === model)) return own.price;
    return null;
  }
  const own = prices?.[task];
  if (own?.price && own.model === model) return own.price;
  // Azure STT — suhbat oilasiga tushmaydi; o'z narxi bo'lmasa null.
  if (/^azure-/i.test(model) || /Neural$/i.test(model)) {
    return own?.price && !own.model ? own.price : null;
  }
  // O'z narxi kiritilmagan, lekin model suhbat bilan bir provayderda
  // (Gemini asosiy — qidiruv va ovoz ham Gemini): suhbat narxi TAXMIN.
  // Aks holda narx kiritilguncha bu sarf umuman sanalmasdi.
  if (prices?.chat.price && modelFamily(model) === prices.chat.provider) {
    return prices.chat.price;
  }
  return null;
}

/**
 * Suhbat narxi — eski provayder modellariniki. Provayder almashsa u yangi
 * modelga O'TMAYDI (Gemini'ning 0,03 $ narxi Claude'ga qo'llanib, rasmiy
 * 4 $ o'rniga sarf 100 baravar kam chiqardi) — tozalanadi. Gemini'dan
 * ketilayotgan bo'lsa va ovoz hamon Gemini'da, ovoz narxi esa kiritilmagan
 * bo'lsa — eski narx ovoz narxiga ko'chadi (u Gemini narxi edi, yo'qolmasin).
 */
export function pricesAfterProviderChange(
  prices: { chat: LlmPrice | null; speech: LlmPrice | null },
  before: LlmProvider,
  after: LlmProvider,
  speechProvider: string,
): { chat: LlmPrice | null; speech: LlmPrice | null } {
  if (before === after) return prices;
  const keepForSpeech =
    before === 'gemini' && speechProvider === 'gemini' && !prices.speech;
  return {
    chat: null,
    speech: keepForSpeech ? prices.chat : prices.speech,
  };
}

/**
 * Narx: keshdan o'qilgan va keshga yozilgan qism O'Z narxida, qolgan kirish
 * oddiy narxda. Kesh narxi noma'lum bo'lsa — oddiy kirish narxida (provayder
 * hisobidan ko'p chiqadi, kam emas). Narx noma'lum bo'lsa `null`: «0 $»
 * limitni jimgina o'chirib qo'ygan bo'lardi.
 */
export function estimateCostUsd(
  usage: LlmUsage,
  price: LlmPrice | null,
): number | null {
  if (!price) return null;
  const cached = Math.max(0, usage.cachedInputTokens ?? 0);
  const written = Math.max(0, usage.cacheWriteTokens ?? 0);
  const plain = Math.max(0, usage.inputTokens - cached - written);
  const cost =
    (plain * price.inputPerM +
      cached * (price.cachedInputPerM ?? price.inputPerM) +
      written * (price.cacheWritePerM ?? price.inputPerM) +
      usage.outputTokens * price.outputPerM) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
