import { describe, expect, it } from 'vitest';
import { DEFAULT_BRAND, brandTones, contrastWithWhite, logoKindFromSize } from './brand-color';

describe('Kabinet asosiy rangi', () => {
  it('rang tanlanmagan — standart suv ko‘ki', () => {
    expect(brandTones(null).accent).toBe(DEFAULT_BRAND);
    expect(brandTones('noto‘g‘ri').accent).toBe(DEFAULT_BRAND);
  });

  it('to‘q rang o‘zgarmaydi', () => {
    const t = brandTones('#9b2c3a');
    expect(t.accent).toBe('#9b2c3a');
    expect(t.adjusted).toBe(false);
  });

  it('juda och rang (sariq) oq matn o‘qiladigan darajada to‘qlashadi', () => {
    const t = brandTones('#ffd400');
    expect(t.adjusted).toBe(true);
    expect(contrastWithWhite(t.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('qorong‘i mavzu tusi ham oq matn bilan o‘qiladi', () => {
    for (const c of ['#0b72b9', '#9b2c3a', '#ffd400', '#12a57a']) {
      expect(contrastWithWhite(brandTones(c).accentDark)).toBeGreaterThanOrEqual(3);
    }
  });

  it('logotip shakli: keng — nomli, kvadrat — belgi', () => {
    expect(logoKindFromSize(400, 100)).toBe('wordmark');
    expect(logoKindFromSize(200, 200)).toBe('mark');
    expect(logoKindFromSize(0, 0)).toBe('mark');
  });
});
