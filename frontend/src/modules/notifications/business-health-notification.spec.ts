import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { healthFindingLines } from './lib/render-notification';
import {
  ASSISTANT_ASK_PROMPT_KEY,
  notificationAssistantAsk,
} from './notification-href';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { ru } from '@/i18n/locales/ru';

function tFor(dict: Record<string, unknown>) {
  return (key: string) => {
    const value = key
      .split('.')
      .reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), dict);
    return typeof value === 'string' ? value : key;
  };
}

/**
 * Ertalabki biznes tahlili xabari: topilmalar foydalanuvchi tilida chiziladi,
 * bosilganda AI yordamchi tahlil savoli bilan ochiladi (web va mobil).
 */
describe('ertalabki biznes tahlili xabari', () => {
  it('topilma kodlari foydalanuvchi tilida, noma’lum kod tashlanadi', () => {
    expect(healthFindingLines(['losses', 'yangi_kod'], tFor(uzLatn))).toEqual([
      '• Topilmagan buyum ishlari ochiq',
    ]);
    expect(healthFindingLines(['losses'], tFor(ru))).toEqual([
      '• Открыты дела о ненайденных предметах',
    ]);
    expect(healthFindingLines([], tFor(uzLatn))).toBeNull();
    expect(healthFindingLines(['yangi_kod'], tFor(uzLatn))).toBeNull();
  });

  it('`ask` faqat ma’lum qiymatda; savol matni tarjimada bor', () => {
    expect(notificationAssistantAsk({ ask: 'health' })).toBe('health');
    expect(notificationAssistantAsk({ ask: 'drop' })).toBeNull();
    expect(notificationAssistantAsk(null)).toBeNull();
    const prompt = tFor(uzLatn)(ASSISTANT_ASK_PROMPT_KEY.health);
    expect(prompt).not.toBe(ASSISTANT_ASK_PROMPT_KEY.health);
  });

  it('web qo‘ng‘irog‘i, toast va mobil — uchalasi ham AI ga olib boradi', () => {
    const root = resolve(__dirname, '../../..');
    const read = (p: string) => readFileSync(resolve(root, p), 'utf8');
    expect(read('src/components/notifications/NotificationBell.tsx')).toContain('notificationAssistantAsk(');
    expect(read('src/modules/notifications/hooks/useRealtimeStream.tsx')).toContain('notificationAssistantAsk(');
    expect(read('../mobile/src/features/notifications/notification-href.ts')).toContain("'/assistant?ask=health'");
    expect(read('../mobile/app/assistant.tsx')).toContain("t('assistant.healthPrompt')");
  });
});
