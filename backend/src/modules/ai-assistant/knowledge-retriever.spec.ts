import type { EmbeddingClient } from './embedding.client';
import { KNOWLEDGE_SECTIONS } from './knowledge';
import { KnowledgeRetrieverService } from './knowledge-retriever.service';
import type { AiEngine } from './llm/ai-tasks';

const good: AiEngine = { provider: 'gemini', apiKey: 'good-key', model: 'm' };
const bad: AiEngine = { provider: 'gemini', apiKey: 'bad-key', model: 'm' };

/** Yaroqsiz kalit bo'sh vektor qaytaradi (EmbeddingClient xatoda shunday). */
function fakeEmbedder(): EmbeddingClient {
  const vec = (i: number) => [1, i % 7, (i * 3) % 5];
  return {
    embed: (engine: AiEngine, texts: string[]) =>
      Promise.resolve(
        engine.apiKey === bad.apiKey ? [] : texts.map((_, i) => vec(i)),
      ),
    embedOne: (engine: AiEngine) =>
      Promise.resolve(engine.apiKey === bad.apiKey ? null : vec(1)),
  } as unknown as EmbeddingClient;
}

describe('KnowledgeRetrieverService — qidiruv tanaffusi kalit bo‘yicha', () => {
  it('bitta korxonaning yaroqsiz kaliti boshqalarning qidiruvini o‘chirmaydi', async () => {
    expect(KNOWLEDGE_SECTIONS.length).toBeGreaterThan(0);
    const retriever = new KnowledgeRetrieverService(fakeEmbedder());

    const failed = await retriever.select(
      '/orders',
      'buyurtma qanday ochiladi',
      bad,
    );
    expect(failed.mode).toBe('lexical');

    const other = await retriever.select(
      '/orders',
      'buyurtma qanday ochiladi',
      good,
    );
    expect(other.mode).toBe('semantic');

    // Yaroqsiz kalitning o'zi tanaffusda qoladi.
    const again = await retriever.select(
      '/orders',
      'buyurtma qanday ochiladi',
      bad,
    );
    expect(again.mode).toBe('lexical');
  });
});
