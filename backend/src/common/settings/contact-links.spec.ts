import {
  CONTACT_PHONES_MAX,
  normalizeInstagramHandle,
  normalizeTelegramHandle,
  sanitizeContactLinks,
} from './contact-links';

describe('contact-links', () => {
  it('Telegram: @, t.me va to‘liq havola bir xil nomga keladi', () => {
    for (const v of ['@navoiy_gilam', 'navoiy_gilam', 't.me/navoiy_gilam', 'https://t.me/navoiy_gilam/']) {
      expect(normalizeTelegramHandle(v)).toBe('navoiy_gilam');
    }
  });

  it('Instagram: havola va @ dan nom ajratiladi', () => {
    for (const v of ['@navoiy.gilam', 'https://www.instagram.com/navoiy.gilam/?hl=ru', 'instagram.com/navoiy.gilam']) {
      expect(normalizeInstagramHandle(v)).toBe('navoiy.gilam');
    }
  });

  it('erkin URL va noto‘g‘ri nom QABUL QILINMAYDI', () => {
    expect(normalizeTelegramHandle('https://evil.example/login')).toBeNull();
    expect(normalizeTelegramHandle('abc')).toBeNull(); // 5 belgidan kam
    expect(normalizeInstagramHandle('javascript:alert(1)')).toBeNull();
    expect(normalizeInstagramHandle('bad..name')).toBeNull();
  });

  it('telefonlar kanonik, takrorsiz va cheklangan', () => {
    const links = sanitizeContactLinks({
      phones: ['90 123 45 67', '+998901234567', '998911112233', 'abc', '+998931112233', '+998941112233'],
    });
    expect(links.phones).toEqual(['+998901234567', '+998911112233', '+998931112233']);
    expect(links.phones.length).toBeLessThanOrEqual(CONTACT_PHONES_MAX);
  });

  it('bo‘sh yoki buzilgan qiymat — bo‘sh aloqa', () => {
    expect(sanitizeContactLinks(null)).toEqual({ phones: [], telegram: null, instagram: null });
    expect(sanitizeContactLinks({ phones: 'x', telegram: 5 })).toEqual({
      phones: [],
      telegram: null,
      instagram: null,
    });
  });
});
