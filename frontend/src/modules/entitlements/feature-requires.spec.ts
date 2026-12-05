import { describe, expect, it } from 'vitest';
import { toggleFeatures, unmetFeatures } from './index';

describe('tarif funksiyalari bog‘liqligi', () => {
  it('yoqilganda `all` keraklisi qo‘shiladi', () => {
    expect(toggleFeatures([], ['customer_bot_ai'], true)).toEqual([
      'customer_bot',
      'customer_bot_ai',
    ]);
  });

  it('`any` da tanlash egasiniki — ogohlantirish qoladi', () => {
    const next = toggleFeatures([], ['kabinet'], true);
    expect(next).toEqual(['kabinet']);
    expect(unmetFeatures(next)).toEqual(['kabinet']);
  });

  it('o‘chirilganda bog‘liqlar zanjir bo‘yicha o‘chadi', () => {
    const all = ['customer_bot', 'bot_ordering', 'customer_bot_ai', 'kabinet'] as const;
    // Bot o'chdi: bot AI ketadi; Kabinetga kirish yo'li yo'q — u ham, keyin buyurtma ham.
    expect(toggleFeatures([...all], ['customer_bot'], false)).toEqual([]);
    // SMS bor bo'lsa Kabinet va undan buyurtma qoladi.
    expect(toggleFeatures([...all, 'customer_sms'], ['customer_bot'], false)).toEqual([
      'bot_ordering',
      'kabinet',
      'customer_sms',
    ]);
  });
});
