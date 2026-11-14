import { Injectable, Logger } from '@nestjs/common';
import { GeminiClient } from './gemini.client';
import type { AiEngine } from './llm/ai-tasks';
import { recordEmbedUsage } from './llm/llm-meter';

/** OpenAI bilan mos DeepInfra embedding manzili (docs.deepinfra.com/apis/embeddings). */
const DEEPINFRA_EMBED_URL = 'https://api.deepinfra.com/v1/openai/embeddings';
const TIMEOUT_EMBED = 15_000;
/**
 * Savolning BITTA vektori shuncha kutiladi. U javobdan oldin turadi:
 * ishlamay qolgan qidiruv har savolni 15 s ushlab turardi (lokal sinovda
 * «tushunish» bosqichi 25 s). Kechiksa — `null`, chaqiruvchi so'z bo'yicha
 * qidiradi va tanaffus qo'yadi. Indeks qurish (ko'p matn) bunga kirmaydi.
 */
const QUERY_EMBED_BUDGET_MS = 4_000;

export type EmbedKind = 'query' | 'document';

/**
 * Qidiruv (embedding) — provayderdan MUSTAQIL. Retrieverlar faqat shu
 * klassni biladi; qaysi provayder ekanini `AiEngine` hal qiladi.
 * Xato bo'lsa bo'sh massiv — chaqiruvchi so'z bo'yicha qidiruvga qaytadi.
 *
 * Sarf hisoblagichga yoziladi (`recordEmbedUsage`): DeepInfra haqiqiy token
 * sonini qaytaradi, Gemini qaytarmaydi — u yerda matn uzunligidan taxmin.
 * `meter: false` — platformaning umumiy ishi (bilim bazasi indeksi).
 */
@Injectable()
export class EmbeddingClient {
  private readonly logger = new Logger(EmbeddingClient.name);

  constructor(private readonly gemini: GeminiClient) {}

  async embed(
    engine: AiEngine,
    texts: string[],
    kind: EmbedKind,
    opts: { meter?: boolean } = {},
  ): Promise<number[][]> {
    if (texts.length === 0) return [];
    if (engine.provider === 'deepinfra') {
      return this.deepinfra(engine, texts, opts.meter !== false);
    }
    if (engine.provider === 'gemini') {
      return this.gemini.embedTexts(
        engine.apiKey,
        texts,
        kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT',
        { meter: opts.meter, model: engine.model },
      );
    }
    // Claude'da embedding yo'q — sozlama buni rad etadi, bu yerga kelmaydi.
    return [];
  }

  async embedOne(
    engine: AiEngine,
    text: string,
    kind: EmbedKind,
  ): Promise<number[] | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), QUERY_EMBED_BUDGET_MS);
    });
    try {
      const vecs = await Promise.race([this.embed(engine, [text], kind), late]);
      if (!vecs) {
        this.logger.warn(
          `Qidiruv vektori ${QUERY_EMBED_BUDGET_MS} ms da kelmadi — so‘z bo‘yicha`,
        );
        return null;
      }
      return vecs[0] ?? null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async deepinfra(
    engine: AiEngine,
    texts: string[],
    meter: boolean,
  ): Promise<number[][]> {
    try {
      const response = await fetch(DEEPINFRA_EMBED_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_EMBED),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${engine.apiKey}`,
        },
        body: JSON.stringify({
          model: engine.model,
          input: texts,
          encoding_format: 'float',
        }),
      });
      const raw = (await response.json().catch(() => null)) as {
        data?: Array<{ embedding?: number[]; index?: number }>;
        usage?: { prompt_tokens?: number };
        error?: { message?: string } | string;
        detail?: unknown;
      } | null;
      if (!response.ok) {
        const msg =
          typeof raw?.error === 'string'
            ? raw.error
            : raw?.error?.message || JSON.stringify(raw?.detail ?? '');
        this.logger.warn(`DeepInfra embed HTTP ${response.status}: ${msg}`);
        return [];
      }
      const rows = [...(raw?.data ?? [])].sort(
        (a, b) => (a.index ?? 0) - (b.index ?? 0),
      );
      const out = rows.map((r) => r.embedding ?? []);
      if (out.length !== texts.length || out.some((v) => v.length === 0)) {
        this.logger.warn('DeepInfra embed: vektorlar soni mos kelmadi');
        return [];
      }
      if (meter) {
        recordEmbedUsage(Number(raw?.usage?.prompt_tokens ?? 0), engine.model);
      }
      return out;
    } catch (err) {
      this.logger.error('DeepInfra embed xato', err as Error);
      return [];
    }
  }
}
