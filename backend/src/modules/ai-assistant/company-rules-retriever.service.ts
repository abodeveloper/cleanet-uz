import { Injectable, Logger } from '@nestjs/common';
import { EmbeddingClient } from './embedding.client';
import type { AiEngine } from './llm/ai-tasks';
import { RulesService } from '../rules/rules.service';
import { UserRole } from '../../common/enums';

/**
 * Bilim bazasining UCHINCHI qatlami — korxonaning O'Z qoidalari.
 *
 * Birinchi ikkitasi (enum'lardan avtomatik faktlar va qo'lda yozilgan
 * tushuntirishlar) hamma korxona uchun bir xil va deploy bilan o'zgaradi.
 * Bu qatlam esa tenantga xos va ish vaqtida tahrirlanadi, shuning uchun u
 * `KnowledgeRetrieverService` ga qo'shilmaydi: u yerdagi kesh butun
 * jarayon uchun bitta va statik korpusga moslangan. Aralashtirilsa bir
 * korxonaning qoidasi boshqasining javobiga tushib ketardi.
 *
 * Kesh kaliti — `companyId + rulesVersion`. Matn tahrirlansa nashr raqami
 * o'sadi va kesh o'zi eskiradi.
 */
@Injectable()
export class CompanyRulesRetrieverService {
  private readonly logger = new Logger(CompanyRulesRetrieverService.name);

  /** Bir so'rovga qo'shiladigan qoida bo'limlari soni. */
  private readonly MAX_SECTIONS = 3;
  /** Shu balldan past bo'lgan bo'lim promptni suyultiradi — qo'shilmaydi. */
  private readonly MIN_SIMILARITY = 0.55;

  private readonly cache = new Map<
    string,
    { version: number; model: string; keys: string[]; vectors: number[][] }
  >();

  constructor(
    private readonly embedder: EmbeddingClient,
    private readonly rules: RulesService,
  ) {}

  /**
   * Savolga eng mos qoida bo'limlari (rol bo'yicha filtrlangan).
   * Korxona bo'limni o'chirgan bo'lsa yoki mos bo'lim topilmasa — bo'sh.
   */
  async select(
    companyId: string | null | undefined,
    role: UserRole | undefined,
    message: string | null | undefined,
    engine: AiEngine | null,
    /** Tsex xodimi — ishlari bo'yicha bo'limlar (`RulesService.forAssistant`). */
    userId?: string,
  ): Promise<{ title: string; body: string }[]> {
    if (!companyId || !role) return [];

    let payload: Awaited<ReturnType<RulesService['forAssistant']>>;
    try {
      payload = await this.rules.forAssistant(companyId, role, userId);
    } catch (error) {
      this.logger.warn(`Qoidalarni o'qib bo'lmadi: ${String(error)}`);
      return [];
    }
    if (!payload.enabled || payload.sections.length === 0) return [];

    const sections = payload.sections;

    const text = (message || '').trim();
    if (text.length < 3) return [];
    // Qidiruv ishi o'chiq (kalit yo'q) — embeddingsiz, so'z bo'yicha.
    if (!engine) return this.lexical(sections, text);

    const vectors = await this.embeddings(
      companyId,
      payload.version,
      sections.map((s) => `${s.title}\n${s.body}`),
      sections.map((s) => s.key),
      engine,
    );
    if (!vectors) {
      // Embedding ishlamasa — sarlavha bo'yicha oddiy so'z ustma-ustligi.
      return this.lexical(sections, text);
    }

    const query = await this.embedder.embedOne(engine, text, 'query');
    if (!query) return this.lexical(sections, text);

    return sections
      .map((section, i) => ({
        section,
        score: cosine(query, vectors[i]),
      }))
      .filter((x) => x.score >= this.MIN_SIMILARITY)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.MAX_SECTIONS)
      .map((x) => ({ title: x.section.title, body: x.section.body }));
  }

  private async embeddings(
    companyId: string,
    version: number,
    texts: string[],
    keys: string[],
    engine: AiEngine,
  ): Promise<number[][] | null> {
    const cached = this.cache.get(companyId);
    if (
      cached &&
      cached.version === version &&
      cached.model === engine.model &&
      cached.keys.length === keys.length &&
      cached.keys.every((key, i) => key === keys[i])
    ) {
      return cached.vectors;
    }

    const vectors = await this.embedder.embed(engine, texts, 'document');
    if (vectors.length !== texts.length) return null;

    this.cache.set(companyId, {
      version,
      model: engine.model,
      keys,
      vectors,
    });
    return vectors;
  }

  /** Zaxira yo'l: savoldagi so'zlar sarlavha yoki matnda uchraydimi. */
  private lexical(
    sections: { key: string; title: string; body: string }[],
    message: string,
  ): { title: string; body: string }[] {
    const words = message
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 4);
    if (words.length === 0) return [];

    return sections
      .map((section) => {
        const haystack = `${section.title} ${section.body}`.toLowerCase();
        return {
          section,
          score: words.filter((w) => haystack.includes(w)).length,
        };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, this.MAX_SECTIONS)
      .map((x) => ({ title: x.section.title, body: x.section.body }));
  }
}

function cosine(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
