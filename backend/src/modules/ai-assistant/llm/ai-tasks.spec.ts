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
  const regions = { azure: 'eastus' };

  it('ish qila olmaydigan provayder tanlanmaydi', () => {
    // Claude'da embedding ham, audio ham yo'q; DeepInfra Whisper webm olmaydi.
    expect(normalizeTaskChoice('embed', 'anthropic')).toBe('gemini');
    expect(normalizeTaskChoice('speech', 'anthropic')).toBe('gemini');
    expect(normalizeTaskChoice('speech', 'deepinfra')).toBe('gemini');
    expect(normalizeTaskChoice('speech', 'azure')).toBe('azure');
    expect(normalizeTaskChoice('tts', 'gemini')).toBe('azure');
    expect(normalizeTaskChoice('tts', 'azure')).toBe('azure');
    expect(normalizeTaskChoice('tts', 'off')).toBe('off');
    expect(normalizeTaskChoice('embed', 'deepinfra')).toBe('deepinfra');
    expect(normalizeTaskChoice('speech', 'off')).toBe('off');
    // Saqlanmagan (eski baza) — bugungi xatti-harakat: Gemini / TTS azure.
    expect(normalizeTaskChoice('embed', null)).toBe('gemini');
    expect(normalizeTaskChoice('tts', null)).toBe('azure');
  });

  it('standart model: qidiruvda embedding, ovozda suhbat yoki Azure', () => {
    expect(taskModel('embed', 'gemini', null, models.gemini)).toBe(
      'gemini-embedding-001',
    );
    expect(taskModel('embed', 'deepinfra', null, models.deepinfra)).toBe(
      'Qwen/Qwen3-Embedding-8B',
    );
    expect(taskModel('speech', 'gemini', null, models.gemini)).toBe(
      'gemini-3.6-flash',
    );
    expect(taskModel('speech', 'azure', null, '')).toBe(
      'azure-fast-transcription',
    );
    expect(taskModel('tts', 'azure', null, '')).toBe('uz-UZ-MadinaNeural');
    expect(taskModel('embed', 'gemini', ' custom ', models.gemini)).toBe(
      'custom',
    );
  });

  it('platforma: tanlangan provayder kaliti yo‘q — ish o‘chiq, boshqasiga o‘tmaydi', () => {
    const keys = { gemini: 'g', anthropic: 'a', deepinfra: null, azure: null };
    expect(platformEngine('embed', 'deepinfra', null, keys, models)).toBeNull();
    expect(platformEngine('embed', 'off', null, keys, models)).toBeNull();
    expect(platformEngine('embed', 'gemini', null, keys, models)).toEqual({
      provider: 'gemini',
      apiKey: 'g',
      model: 'gemini-embedding-001',
    });
    // Azure: kalit bor, region yo‘q → o‘chiq.
    expect(
      platformEngine(
        'speech',
        'azure',
        null,
        { ...keys, azure: 'az' },
        models,
        {},
      ),
    ).toBeNull();
    expect(
      platformEngine(
        'speech',
        'azure',
        null,
        { ...keys, azure: 'az' },
        models,
        regions,
      ),
    ).toMatchObject({
      provider: 'azure',
      apiKey: 'az',
      region: 'eastus',
      model: 'azure-fast-transcription',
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
    expect(
      ownEngine(
        'speech',
        'anthropic',
        { anthropic: 'a', azure: 'az' },
        models,
        regions,
      ),
    ).toMatchObject({ provider: 'azure', apiKey: 'az', region: 'eastus' });
    expect(
      ownEngine(
        'tts',
        'gemini',
        { gemini: 'g', azure: 'az' },
        models,
        regions,
      ),
    ).toMatchObject({ provider: 'azure', model: 'uz-UZ-MadinaNeural' });
  });
});
