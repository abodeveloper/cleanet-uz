import { describe, expect, it } from 'vitest';
import { includedBy, overrideBreaks, toggleFeatures, unmetFeatures } from './index';

describe('tarif funksiyalari bog‘liqligi', () => {
  it('yoqilganda `all` keraklisi qo‘shiladi', () => {
    expect(toggleFeatures([], ['customer_bot_ai'], true)).toEqual([
      'customer_bot',
      'customer_bot_ai',
      'kabinet',
    ]);
  });

  it('Kabinet bot bilan birga keladi, alohida o‘chirilmaydi', () => {
    expect(toggleFeatures([], ['customer_bot'], true)).toEqual(['customer_bot', 'kabinet']);
    const on = toggleFeatures(['customer_bot', 'kabinet'], ['kabinet'], false);
    expect(on).toContain('kabinet');
    expect(includedBy(on, 'kabinet')).toBe('customer_bot');
    expect(includedBy(['customer_sms', 'kabinet'], 'kabinet')).toBeNull();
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

describe('korxona qo‘shimchasi bog‘liqligi', () => {
  const plan = ['customer_bot', 'kabinet', 'customer_sms'] as const;

  it('kerakli funksiyasiz berilmaydi; bog‘liqi ishlab turgani olinmaydi', () => {
    expect(overrideBreaks([...plan], 'instagram_ai', 'grant', false)).toEqual(['instagram_ai']);
    expect(overrideBreaks([...plan, 'customer_bot_ai'], 'customer_bot', 'revoke', true)).toEqual([
      'customer_bot_ai',
    ]);
    // Kabinet SMS orqali ham ochiladi.
    expect(overrideBreaks([...plan], 'customer_bot', 'revoke', true)).toEqual([]);
  });

  it('avvaldan buzuq holat tuzatishni to‘smaydi', () => {
    expect(overrideBreaks(['customer_bot_ai', 'kabinet', 'customer_sms'], 'customer_bot', 'default', true)).toEqual([]);
  });
});
