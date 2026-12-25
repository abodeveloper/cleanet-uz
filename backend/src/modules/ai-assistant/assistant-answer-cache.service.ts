import { Injectable } from '@nestjs/common';
import { normalizeText } from './knowledge';
import type { AssistantNavLink } from './tools/assistant-tool.types';

export type CachedAnswer = {
  answer: string;
  model: string;
  sources: string[];
  links: AssistantNavLink[];
  /** Javob ostidagi taklif savollar. */
  suggestions?: string[];
  /** Vizual blok (qo'llanma qadamlari) — usiz takroriy savolda yo'qolardi. */
  ui?: string;
  uiAt?: number;
  retrievalMode: string;
};

export type AnswerCacheKeyParts = {
  companyId: string | null;
  userId: string;
  role: string;
  locale: string;
  pagePath?: string | null;
  message: string;
  /**
   * Javob SHAKLI va uni yozgan model: web vizual blok so'raydi, mobil yo'q —
   * biriniki ikkinchisiga berilmasin; model almashganda eski modelning
   * javobi 15 daqiqa qaytib turmasin.
   */
  variant?: string;
};

/**
 * FAQAT qo‘llanma savollari uchun javob keshi (jonli ma'lumotsiz).
 *
 * Bilim bazasi ish vaqtida o‘zgarmaydi, shuning uchun bir xil savolga
 * bir xil javob qaytadi — takroriy «qanday qilaman?» savollari uchun
 * Gemini ga qayta chiqmaymiz. Jonli ma'lumotli yoki suhbat davomidagi
 * savollar HECH QACHON keshlanmaydi (raqamlar eskiradi).
 */
@Injectable()
export class AssistantAnswerCacheService {
  private readonly ttlMs = 15 * 60_000;
  private readonly maxEntries = 200;
  private readonly store = new Map<
    string,
    { value: CachedAnswer; expiresAt: number }
  >();

  buildKey(parts: AnswerCacheKeyParts): string {
    return [
      parts.companyId ?? '-',
      parts.userId,
      parts.role,
      parts.locale,
      (parts.pagePath || '/').split('?')[0],
      parts.variant ?? '-',
      normalizeText(parts.message),
    ].join('|');
  }

  get(key: string): CachedAnswer | null {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    // LRU: ishlatilgani oxiriga ko‘chadi.
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  set(key: string, value: CachedAnswer): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    while (this.store.size > this.maxEntries) {
      const [oldest] = this.store.keys();
      if (oldest === undefined) break;
      this.store.delete(oldest);
    }
  }

  clear(): void {
    this.store.clear();
  }
}
