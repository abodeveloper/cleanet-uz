import { AssistantAnswerCacheService } from './assistant-answer-cache.service';
import type { CachedAnswer } from './assistant-answer-cache.service';

describe('AssistantAnswerCacheService', () => {
  const value: CachedAnswer = {
    answer: 'Javob',
    model: 'gemini-3.6-flash',
    sources: ['overview'],
    links: [],
    retrievalMode: 'semantic',
  };

  const key = (
    over: Partial<Parameters<AssistantAnswerCacheService['buildKey']>[0]> = {},
  ) => ({
    companyId: 'c1',
    userId: 'u1',
    role: 'operator',
    locale: 'uz-latn',
    pagePath: '/orders',
    message: 'Buyurtmani qanday yopaman?',
    ...over,
  });

  let cache: AssistantAnswerCacheService;
  beforeEach(() => {
    cache = new AssistantAnswerCacheService();
  });

  it('saqlangan javobni qaytaradi', () => {
    const k = cache.buildKey(key());
    cache.set(k, value);
    expect(cache.get(k)).toEqual(value);
  });

  it('boshqa korxona yoki rol uchun kesh ulashilmaydi', () => {
    cache.set(cache.buildKey(key()), value);
    expect(cache.get(cache.buildKey(key({ companyId: 'c2' })))).toBeNull();
    expect(cache.get(cache.buildKey(key({ role: 'cashier' })))).toBeNull();
    expect(cache.get(cache.buildKey(key({ locale: 'ru' })))).toBeNull();
    // Javobda ism bor: «ismim nima» ga hamkasbining ismi chiqmasin.
    expect(cache.get(cache.buildKey(key({ userId: 'u2' })))).toBeNull();
  });

  it('yozilish farqi (katta harf, apostrof) bir xil kalit beradi', () => {
    expect(cache.buildKey(key({ message: 'Buyurtmani QANDAY yopaman?' }))).toBe(
      cache.buildKey(key()),
    );
  });

  it('muddati o‘tgan yozuv qaytmaydi', () => {
    const k = cache.buildKey(key());
    cache.set(k, value);
    const realNow = Date.now;
    Date.now = () => realNow() + 16 * 60_000;
    try {
      expect(cache.get(k)).toBeNull();
    } finally {
      Date.now = realNow;
    }
  });

  it('hajm chegarasidan oshganda eng eskisi chiqarib tashlanadi', () => {
    const first = cache.buildKey(key({ message: 'savol-0' }));
    for (let i = 0; i < 205; i += 1) {
      cache.set(cache.buildKey(key({ message: `savol-${i}` })), value);
    }
    expect(cache.get(first)).toBeNull();
    expect(cache.get(cache.buildKey(key({ message: 'savol-204' })))).toEqual(
      value,
    );
  });

  it('javob shakli va modeli kalitga kiradi (web blokli ↔ mobil, eski model)', () => {
    const svc = new AssistantAnswerCacheService();
    const base = {
      companyId: 'c',
      userId: 'u',
      role: 'company_admin',
      locale: 'uz-latn',
      message: 'tushum',
    };
    const web = svc.buildKey({ ...base, variant: 'deepinfra:a:rich' });
    expect(web).not.toBe(
      svc.buildKey({ ...base, variant: 'deepinfra:a:plain' }),
    );
    expect(web).not.toBe(
      svc.buildKey({ ...base, variant: 'deepinfra:b:rich' }),
    );
  });
});
