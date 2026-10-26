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
type Meter = LlmUsage & { calls: number };

const storage = new AsyncLocalStorage<Meter>();

export function withLlmMeter<T>(fn: () => Promise<T>): Promise<T> {
  return storage.run({ inputTokens: 0, outputTokens: 0, calls: 0 }, fn);
}

export function recordLlmUsage(usage: LlmUsage | null): void {
  const meter = storage.getStore();
  if (!meter || !usage) return;
  meter.inputTokens += usage.inputTokens;
  meter.outputTokens += usage.outputTokens;
  meter.calls += 1;
}

/** Joriy savol sarfi; hisoblagichsiz chaqiruvda — `null`. */
export function currentLlmUsage(): (LlmUsage & { calls: number }) | null {
  const meter = storage.getStore();
  return meter ? { ...meter } : null;
}
