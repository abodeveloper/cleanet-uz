import { withoutDots } from './without-dots.util';

describe('withoutDots', () => {
  it('saqlangan manzil va eski so‘rov vergul bilan ko‘rinadi', () => {
    expect(
      withoutDots('Uzar ko‘chasi, 62 · 2-podyezd, 5-qavat · Mo‘ljal: Makro'),
    ).toBe('Uzar ko‘chasi, 62, 2-podyezd, 5-qavat, Mo‘ljal: Makro');
  });

  it('bo‘sh qiymat va ro‘yxat belgisi o‘zgarmaydi', () => {
    expect(withoutDots(null)).toBeNull();
    expect(withoutDots(undefined)).toBeUndefined();
    expect(withoutDots('Narxlar:\n· Gilam\n· Parda')).toBe(
      'Narxlar:\n· Gilam\n· Parda',
    );
  });
});
