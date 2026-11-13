import {
  normalizeTaskChoice,
  ownEngine,
  platformEngine,
  taskModel,
} from './ai-tasks';

/**
 * AI ishlari: har ish o'z provayderi bilan, kalit yo'q bo'lsa — O'CHIQ.
 * Boshqa kalitga jim o'tish yo'q (pul kimning kalitidan ketsa, hisob o'shaniki).
 */
describe('AI ishlari (ai-tasks)', () => {
  const models = {
    gemini: 'gemini-3.6-flash',
    anthropic: 'claude-opus-5-5',
    deepinfra: 'deepseek-ai/DeepSeek-V4-Flash',
  };

  it('ish qila olmaydigan provayder tanlanmaydi', () => {
    // Claude'da embedding ham, audio ham yo'q; DeepInfra Whisper webm olmaydi.
    expect(normalizeTaskChoice('embed', 'anthropic')).toBe('gemini');
    expect(normalizeTaskChoice('speech', 'anthropic')).toBe('gemini');
    expect(normalizeTaskChoice('speech', 'deepinfra')).toBe('gemini');
    expect(normalizeTaskChoice('embed', 'deepinfra')).toBe('deepinfra');
    expect(normalizeTaskChoice('speech', 'off')).toBe('off');
    // Saqlanmagan (eski baza) — bugungi xatti-harakat: Gemini.
    expect(normalizeTaskChoice('embed', null)).toBe('gemini');
  });

  it('standart model: qidiruvda embedding modeli, ovozda suhbat modeli', () => {
    expect(taskModel('embed', 'gemini', null, models.gemini)).toBe(
      'gemini-embedding-001',
    );
    expect(taskModel('embed', 'deepinfra', null, models.deepinfra)).toBe(
      'Qwen/Qwen3-Embedding-8B',
    );
    expect(taskModel('speech', 'gemini', null, models.gemini)).toBe(
      'gemini-3.6-flash',
    );
    expect(taskModel('embed', 'gemini', ' custom ', models.gemini)).toBe(
      'custom',
    );
  });

  it('platforma: tanlangan provayder kaliti yo‘q — ish o‘chiq, boshqasiga o‘tmaydi', () => {
    const keys = { gemini: 'g', anthropic: 'a', deepinfra: null };
    expect(platformEngine('embed', 'deepinfra', null, keys, models)).toBeNull();
    expect(platformEngine('embed', 'off', null, keys, models)).toBeNull();
    expect(platformEngine('embed', 'gemini', null, keys, models)).toEqual({
      provider: 'gemini',
      apiKey: 'g',
      model: 'gemini-embedding-001',
    });
  });

  it('o‘z kaliti: suhbat provayderi qila olsa — o‘sha, aks holda boshqa o‘z kaliti', () => {
    expect(
      ownEngine('embed', 'deepinfra', { deepinfra: 'd', gemini: 'g' }, models),
    ).toMatchObject({ provider: 'deepinfra', apiKey: 'd' });
    expect(
      ownEngine(
        'embed',
        'anthropic',
        { anthropic: 'a', deepinfra: 'd' },
        models,
      ),
    ).toMatchObject({ provider: 'deepinfra', apiKey: 'd' });
    expect(
      ownEngine('speech', 'anthropic', { anthropic: 'a' }, models),
    ).toBeNull();
  });
});
