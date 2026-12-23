import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { MESSAGE_STAGES, messageRoute, NAMED_MESSAGES } from './auto-messages';

describe('avtomatik xabarlar jadvali', () => {
  it('gap kanallar holatiga mos', () => {
    expect(messageRoute(true, true, false)).toBe('either');
    expect(messageRoute(true, true, true)).toBe('everyone');
    expect(messageRoute(true, false, true)).toBe('botOnly');
    expect(messageRoute(false, true, false)).toBe('smsOnly');
    expect(messageRoute(false, false, false)).toBe('nothing');
  });

  it('har mavzu bitta bosqichda va o‘z matni bor', () => {
    expect(new Set(NAMED_MESSAGES).size).toBe(NAMED_MESSAGES.length);
    const texts = uzLatn.smsSection.auto.messages as Record<string, { title: string; when: string }>;
    for (const key of [...NAMED_MESSAGES, 'codes']) {
      expect(texts[key]?.title, key).toBeTruthy();
      expect(texts[key]?.when, key).toBeTruthy();
    }
    const stages = uzLatn.smsSection.auto.stages as Record<string, string>;
    for (const s of [...MESSAGE_STAGES.map((x) => x.key), 'login']) expect(stages[s], s).toBeTruthy();
  });
});
