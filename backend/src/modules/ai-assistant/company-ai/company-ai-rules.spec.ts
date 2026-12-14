import {
  buildOwnLlmConfig,
  companyOwnKeyReady,
  limitsForKeySource,
  normalizeAiKeySource,
  normalizeCompanyLlmProvider,
  ownKeyFailure,
  personCeilingFor,
} from './company-ai-rules';

const emptyKeys = {
  geminiApiKey: null as string | null,
  geminiModel: null as string | null,
  anthropicApiKey: null as string | null,
  anthropicModel: null as string | null,
  deepinfraApiKey: null as string | null,
  deepinfraModel: null as string | null,
  azureSpeechApiKey: null as string | null,
  azureSpeechRegion: null as string | null,
};

describe('company-ai-rules', () => {
  it('tanlov: noma’lum → platform', () => {
    expect(normalizeAiKeySource(null)).toBe('platform');
    expect(normalizeAiKeySource('own')).toBe('own');
    expect(normalizeAiKeySource('platform')).toBe('platform');
  });

  it('provayder: noma’lum → gemini', () => {
    expect(normalizeCompanyLlmProvider(null)).toBe('gemini');
    expect(normalizeCompanyLlmProvider('anthropic')).toBe('anthropic');
    expect(normalizeCompanyLlmProvider('deepinfra')).toBe('deepinfra');
  });

  it('o‘z kaliti tayyorligi — tanlangan provayderga qarab', () => {
    expect(
      companyOwnKeyReady({
        ...emptyKeys,
        aiKeySource: 'own',
        aiLlmProvider: 'gemini',
        geminiApiKey: 'g',
      }),
    ).toBe(true);
    expect(
      companyOwnKeyReady({
        ...emptyKeys,
        aiKeySource: 'own',
        aiLlmProvider: 'anthropic',
        geminiApiKey: 'g',
      }),
    ).toBe(false);
    expect(
      companyOwnKeyReady({
        ...emptyKeys,
        aiKeySource: 'own',
        aiLlmProvider: 'deepinfra',
        deepinfraApiKey: 'd',
      }),
    ).toBe(true);
  });

  it('platform tanlanganda own config null', () => {
    expect(
      buildOwnLlmConfig({
        ...emptyKeys,
        aiKeySource: 'platform',
        aiLlmProvider: 'gemini',
        geminiApiKey: 'g',
      }),
    ).toBeNull();
  });

  it('own + gemini → keySource own', () => {
    const cfg = buildOwnLlmConfig({
      ...emptyKeys,
      aiKeySource: 'own',
      aiLlmProvider: 'gemini',
      geminiApiKey: 'secret-g',
      geminiModel: 'gemini-x',
      anthropicApiKey: 'secret-a',
    });
    expect(cfg).toMatchObject({
      provider: 'gemini',
      apiKey: 'secret-g',
      model: 'gemini-x',
      keySource: 'own',
    });
  });

  it('own + deepinfra → model erkin', () => {
    const cfg = buildOwnLlmConfig({
      ...emptyKeys,
      aiKeySource: 'own',
      aiLlmProvider: 'deepinfra',
      deepinfraApiKey: 'di-key',
      deepinfraModel: 'Qwen/Qwen3.5-27B',
    });
    expect(cfg).toMatchObject({
      provider: 'deepinfra',
      apiKey: 'di-key',
      model: 'Qwen/Qwen3.5-27B',
      keySource: 'own',
    });
  });

  it('own + Claude: qidiruv va ovoz korxonaning O‘Z Gemini kalitidan', () => {
    const cfg = buildOwnLlmConfig({
      ...emptyKeys,
      aiKeySource: 'own',
      aiLlmProvider: 'anthropic',
      anthropicApiKey: 'a-key',
      geminiApiKey: 'g-key',
    });
    expect(cfg?.embed).toMatchObject({ provider: 'gemini', apiKey: 'g-key' });
    expect(cfg?.speech).toMatchObject({ provider: 'gemini', apiKey: 'g-key' });
  });

  it('own + Claude, boshqa kalit yo‘q — qidiruv va ovoz O‘CHIQ (Cleanet kalitiga o‘tilmaydi)', () => {
    const cfg = buildOwnLlmConfig({
      ...emptyKeys,
      aiKeySource: 'own',
      aiLlmProvider: 'anthropic',
      anthropicApiKey: 'a-key',
    });
    expect(cfg?.embed).toBeNull();
    expect(cfg?.speech).toBeNull();
  });

  it('own + DeepInfra: qidiruv o‘zida, ovoz yo‘q (DeepInfra Whisper webm olmaydi)', () => {
    const cfg = buildOwnLlmConfig({
      ...emptyKeys,
      aiKeySource: 'own',
      aiLlmProvider: 'deepinfra',
      deepinfraApiKey: 'di-key',
    });
    expect(cfg?.embed).toMatchObject({
      provider: 'deepinfra',
      model: 'Qwen/Qwen3-Embedding-8B',
    });
    expect(cfg?.speech).toBeNull();
  });

  it('o‘z kalitida oylik $ chegara o‘chadi', () => {
    const base = { dailyUser: 30, monthlyCompanyUsd: 5 };
    expect(limitsForKeySource(base, 'own').monthlyCompanyUsd).toBe(0);
    expect(limitsForKeySource(base, 'platform').monthlyCompanyUsd).toBe(5);
  });

  it('o‘z kalitida Cleanet kunlik maksimumi ham, korxonaga alohidasi ham ishlamaydi', () => {
    expect(personCeilingFor({ ownKey: true, dailyUser: 25 }, 30)).toBe(0);
    expect(personCeilingFor({ ownKey: true, dailyUser: null }, 30)).toBe(0);
    expect(personCeilingFor({ ownKey: false, dailyUser: 25 }, 30)).toBe(25);
    expect(personCeilingFor({ ownKey: false, dailyUser: null }, 30)).toBe(30);
  });
});

describe('ownKeyFailure — o‘z kaliti yiqilganda kim nima ko‘radi', () => {
  it('xodim kalitni tuzata olmaydi — umumiy jumla, texnik maslahatsiz', () => {
    const staff = ownKeyFailure('auth', false);
    expect(staff.message).toMatch(/Rahbaringizga ayting/);
    expect(staff.message).not.toMatch(/Billing|Project|Sozlamalar/);
    expect(staff.notify).toBe(true);
  });

  it('rahbar — aniq sabab va qayerda tuzatiladi', () => {
    expect(ownKeyFailure('auth', true).message).toMatch(
      /Sozlamalar → AI yordamchi/,
    );
    expect(ownKeyFailure('quota', true).message).toMatch(/limiti tugadi/);
    expect(ownKeyFailure('model', true).message).toMatch(/model/i);
  });

  it('vaqtincha xato (tarmoq) — rahbarga xabar yuborilmaydi', () => {
    expect(ownKeyFailure('other', false).notify).toBe(false);
    expect(ownKeyFailure('other', false).message).not.toMatch(/kalit/);
  });
});
