import { Injectable, Logger } from '@nestjs/common';
import { GeminiClient } from './gemini.client';
import {
  assembleSections,
  KNOWLEDGE_SECTIONS,
  KnowledgeSection,
  scoreSections,
} from './knowledge';

export type RetrievalResult = {
  sections: KnowledgeSection[];
  mode: 'semantic' | 'lexical';
};

/**
 * Bilim bazasidan tegishli bo‘limlarni tanlaydi.
 * Gibrid: leksik ball (keyword/path) + semantik (embedding cosine).
 * Embedding mavjud bo‘lmasa yoki xato bo‘lsa — leksik zaxiraga tushadi.
 */
@Injectable()
export class KnowledgeRetrieverService {
  private readonly logger = new Logger(KnowledgeRetrieverService.name);

  /** Bo‘lim embeddinglari — KNOWLEDGE_SECTIONS tartibida. */
  private docEmbeddings: number[][] | null = null;
  private docSignature = '';
  private building: Promise<void> | null = null;

  // Gibrid vaznlar
  private readonly SEMANTIC_WEIGHT = 0.65;
  private readonly LEXICAL_WEIGHT = 0.35;

  /** Eng yaxshi balldan shu ulushdan past bo‘limlar promptga qo‘shilmaydi. */
  private readonly RELEVANCE_RATIO = 0.45;
  /** Ball past bo‘lsa ham shuncha bo‘lim qoladi (kontekst yo‘qolmasin). */
  private readonly MIN_SECTIONS = 3;

  /** Embedding uzluksiz xato bersa — shu vaqtgacha qayta urinilmaydi. */
  private embedCooldownUntil = 0;
  private readonly EMBED_COOLDOWN_MS = 60_000;

  constructor(private readonly gemini: GeminiClient) {}

  async select(
    pagePath: string | null | undefined,
    message: string | null | undefined,
    apiKey: string | null,
  ): Promise<RetrievalResult> {
    const lexical = scoreSections(pagePath, message);
    const text = (message || '').trim();

    // Savol juda qisqa/bo‘sh, embedding vaqtincha ishlamayapti yoki Gemini
    // kaliti yo'q (Claude tanlangan — embedding faqat Gemini'da).
    if (!apiKey || text.length < 3 || Date.now() < this.embedCooldownUntil) {
      return {
        sections: this.lexicalOnly(lexical, pagePath, message),
        mode: 'lexical',
      };
    }

    const queryVec = await this.gemini.embedText(
      apiKey,
      text,
      'RETRIEVAL_QUERY',
    );
    if (!queryVec) {
      this.embedCooldownUntil = Date.now() + this.EMBED_COOLDOWN_MS;
      return {
        sections: this.lexicalOnly(lexical, pagePath, message),
        mode: 'lexical',
      };
    }

    await this.ensureDocEmbeddings(apiKey);
    if (
      !this.docEmbeddings ||
      this.docEmbeddings.length !== KNOWLEDGE_SECTIONS.length
    ) {
      this.embedCooldownUntil = Date.now() + this.EMBED_COOLDOWN_MS;
      return {
        sections: this.lexicalOnly(lexical, pagePath, message),
        mode: 'lexical',
      };
    }
    this.embedCooldownUntil = 0;

    const maxLex = Math.max(1, ...lexical.map((x) => x.score));
    const cosines = this.docEmbeddings.map((vec) => this.cosine(queryVec, vec));
    // Kosinuslar tor oraliqda (≈0.5–0.9) to‘planadi. (cos+1)/2 bilan bu farq
    // yanada siqilib, semantik signal leksik ball ostida ko‘rinmay qoladi.
    // Shuning uchun kuzatilgan min–max oralig‘i bo‘yicha normallashtiramiz.
    const minSem = Math.min(...cosines);
    const maxSem = Math.max(...cosines);
    const semSpan = maxSem - minSem;

    const scored = KNOWLEDGE_SECTIONS.map((section, i) => {
      const lexNorm = (lexical[i]?.score ?? 0) / maxLex;
      const semNorm = semSpan > 1e-6 ? (cosines[i] - minSem) / semSpan : 0;
      return {
        section,
        score: this.SEMANTIC_WEIGHT * semNorm + this.LEXICAL_WEIGHT * lexNorm,
      };
    }).sort((a, b) => b.score - a.score);

    // Aloqasiz bo‘limlar promptni suyultirmasin: eng yaxshi balldan
    // sezilarli past bo‘lganlari tashlanadi (majburiylar keyin qo‘shiladi).
    const top = scored[0]?.score ?? 0;
    const cutoff = top * this.RELEVANCE_RATIO;
    const relevant = scored.filter(
      (x, i) => i < this.MIN_SECTIONS || x.score >= cutoff,
    );

    return {
      sections: assembleSections(
        relevant.map((x) => x.section),
        pagePath,
        message,
      ),
      mode: 'semantic',
    };
  }

  private lexicalOnly(
    lexical: ReturnType<typeof scoreSections>,
    pagePath: string | null | undefined,
    message: string | null | undefined,
  ): KnowledgeSection[] {
    const ordered = lexical
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.section);
    return assembleSections(ordered, pagePath, message);
  }

  /** Bo‘lim embeddinglarini bir marta hisoblab keshlaydi (kontent o‘zgarsa qayta). */
  private async ensureDocEmbeddings(apiKey: string): Promise<void> {
    const signature = this.computeSignature();
    if (this.docEmbeddings && this.docSignature === signature) return;
    if (this.building) return this.building;

    this.building = (async () => {
      const texts = KNOWLEDGE_SECTIONS.map(
        (s) => `${s.title}\n${s.keywords.join(', ')}\n${s.content}`,
      );
      // Butun platformaning umumiy indeksi — birinchi savol bergan
      // korxonaning hisobiga yozilmaydi.
      const vectors = await this.gemini.embedTexts(
        apiKey,
        texts,
        'RETRIEVAL_DOCUMENT',
        { meter: false },
      );
      if (vectors.length === KNOWLEDGE_SECTIONS.length) {
        this.docEmbeddings = vectors;
        this.docSignature = signature;
        this.logger.log(
          `Bilim bazasi embeddinglari tayyor (${vectors.length} bo‘lim)`,
        );
      } else {
        this.logger.warn('Bilim embeddinglari to‘liq emas — leksik rejim');
      }
    })().finally(() => {
      this.building = null;
    });

    return this.building;
  }

  private computeSignature(): string {
    return KNOWLEDGE_SECTIONS.map((s) => `${s.id}:${s.content.length}`).join(
      '|',
    );
  }

  private cosine(a: number[], b: number[]): number {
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
}
