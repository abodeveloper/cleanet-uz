import { hasPrivacyConsent } from './privacy-consent';
import { privacyPolicyText } from './privacy-policy-text';

describe('maxfiylik siyosati', () => {
  const of = (l: 'uz' | 'ru' | 'en') =>
    privacyPolicyText(l, { name: 'Toza Gilam', phone: null });

  it('AI xizmatiga yuborilishi uch tilda ham yozilgan', () => {
    for (const [l, re] of [
      ['uz', /sun’iy intellekt xizmatiga.*Google.*chet elda/],
      ['ru', /искусственного интеллекта.*Google.*за границей/],
      ['en', /artificial intelligence service.*Google.*abroad/],
    ] as const) {
      expect(of(l).sections[3].items.join(' ')).toMatch(re);
    }
  });

  it('tillar bir xil tuzilishda — biror band tushib qolmasin', () => {
    const shape = (l: 'uz' | 'ru' | 'en') =>
      of(l).sections.map((s) => s.items.length);
    expect(shape('ru')).toEqual(shape('uz'));
    expect(shape('en')).toEqual(shape('uz'));
  });

  it('eski matnga rozilik (1) yetmaydi — qayta so‘raladi', () => {
    expect(hasPrivacyConsent(1)).toBe(false);
    expect(hasPrivacyConsent(2)).toBe(true);
  });
});
