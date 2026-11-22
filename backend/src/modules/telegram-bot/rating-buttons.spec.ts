import { RATING_REASONS } from '../../common/settings/customer-bot';
import {
  RATE_REASON_CALLBACK_PREFIX,
  parseRateCallback,
  parseRateReasonCallback,
  ratingKeyboard,
  ratingReasonKeyboard,
} from './telegram-customer-copy';
import { withBotLocale } from './telegram-locale';

const ORDER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
type Kb = { inline_keyboard: { text: string; callback_data: string }[][] };

describe('botdagi baho tugmalari', () => {
  it('har baho alohida qatorda, ma’nosi yozilgan, eng yaxshisi tepada', () => {
    const kb = withBotLocale('uz', () => ratingKeyboard(ORDER)) as Kb;
    expect(kb.inline_keyboard.every((row) => row.length === 1)).toBe(true);
    expect(kb.inline_keyboard.map((r) => r[0].text)).toEqual([
      'Hammasi a’lo ⭐⭐⭐⭐⭐',
      'Yaxshi ⭐⭐⭐⭐',
      'Qoniqarli ⭐⭐⭐',
      'Yoqmadi ⭐⭐',
      'Shikoyatim bor',
    ]);
    // Bazada baho 1–5: «Shikoyatim bor» = 1.
    expect(parseRateCallback(kb.inline_keyboard[4][0].callback_data)).toEqual({
      orderId: ORDER,
      stars: 1,
    });
  });

  it('ruscha tanlagan mijozga — ruscha yozuv', () => {
    const kb = withBotLocale('ru', () => ratingKeyboard(ORDER)) as Kb;
    expect(kb.inline_keyboard[0][0].text).toBe('Всё отлично ⭐⭐⭐⭐⭐');
    expect(kb.inline_keyboard[4][0].text).toBe('Хочу пожаловаться');
  });

  it('sabab tugmalari: har biri qatorda, callback 64 baytdan oshmaydi', () => {
    const kb = withBotLocale('uz', () =>
      ratingReasonKeyboard(ORDER, RATING_REASONS),
    ) as Kb;
    expect(kb.inline_keyboard).toHaveLength(RATING_REASONS.length);
    for (const [btn] of kb.inline_keyboard) {
      expect(btn.callback_data.startsWith(RATE_REASON_CALLBACK_PREFIX)).toBe(
        true,
      );
      expect(Buffer.byteLength(btn.callback_data)).toBeLessThanOrEqual(64);
    }
    expect(parseRateReasonCallback(`rrs:${ORDER}:late`)).toEqual({
      orderId: ORDER,
      reason: 'late',
    });
    expect(kb.inline_keyboard[0][0].text).toBe('Kech olib kelishdi');
  });
});
