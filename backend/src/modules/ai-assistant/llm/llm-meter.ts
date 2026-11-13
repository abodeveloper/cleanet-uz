import { AsyncLocalStorage } from 'async_hooks';
import type { LlmUsage } from './llm.types';

/**
 * Bitta savolga ketgan BARCHA model chaqiruvlarining tokeni.
 *
 * Bir savol bir necha chaqiruvdan iborat: reja, chuqurlashtirish (≤ 2),
 * amal taklifi va javob. Faqat oxirgi javobni sanash sarfni bir necha
 * barobar kam ko'rsatardi. Hisoblagich so'rov konteksti bo'ylab yuradi
 * (`AsyncLocalStorage`), shuning uchun reja va amal servislari uni
 * uzatishi shart emas — `LlmClient` har chaqiruvdan keyin o'zi yozadi.
 */
type Meter = LlmUsage & {
  calls: number;
  /**
   * Qidiruv (embedding) tokenlari — ALOHIDA: boshqa model (Gemini embedding)
   * va boshqa narx; javob modelining narxi bilan qo'shib hisoblanmasin.
   */
  embedTokens: number;
  /** Qidiruv modeli — narx shu model bo'yicha (`priceFor('embed', …)`). */
  embedModel: string | null;
};

const storage = new AsyncLocalStorage<Meter>();

export function withLlmMeter<T>(fn: () => Promise<T>): Promise<T> {
  return storage.run(
    {
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      cacheWriteTokens: 0,
      calls: 0,
      embedTokens: 0,
      embedModel: null,
    },
    fn,
  );
}

export function recordLlmUsage(usage: LlmUsage | null): void {
  const meter = storage.getStore();
  if (!meter || !usage) return;
  meter.inputTokens += usage.inputTokens;
  meter.outputTokens += usage.outputTokens;
  meter.cachedInputTokens =
    (meter.cachedInputTokens ?? 0) + (usage.cachedInputTokens ?? 0);
  meter.cacheWriteTokens =
    (meter.cacheWriteTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
  meter.calls += 1;
}

/** Joriy savol sarfi; hisoblagichsiz chaqiruvda — `null`. */
export function currentLlmUsage(): (LlmUsage & { calls: number }) | null {
  const meter = storage.getStore();
  if (!meter) return null;
  const {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    calls,
  } = meter;
  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheWriteTokens,
    calls,
  };
}

/** Qidiruv (embedding) tokenlari — taxmin (`estimateEmbedTokens`). */
export function recordEmbedUsage(tokens: number, model: string): void {
  const meter = storage.getStore();
  if (!meter || !(tokens > 0)) return;
  meter.embedTokens += tokens;
  meter.embedModel = model;
}

/** Joriy savolning qidiruv sarfi: tokenlar va model. */
export function currentEmbedUsage(): { tokens: number; model: string } | null {
  const meter = storage.getStore();
  if (!meter || meter.embedTokens <= 0 || !meter.embedModel) return null;
  return { tokens: meter.embedTokens, model: meter.embedModel };
}

/**
 * Embedding API token sonini QAYTARMAYDI — matn uzunligidan taxmin.
 * 3 belgi ≈ 1 token: o'zbek/rus matni inglizchadan ko'proq token beradi,
 * taxmin ozroq emas, ko'proq tomonda bo'lsin (chegara uchun xavfsiz).
 */
export function estimateEmbedTokens(texts: string[]): number {
  return texts.reduce((sum, t) => sum + Math.ceil(t.length / 3), 0);
}
