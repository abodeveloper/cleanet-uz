import {
  CONTACT_PHONES_MAX,
  normalizeSocial,
  prettyPhone,
  sanitizeContactLinks,
  socialDisplay,
  socialUrl,
} from './contact-links';

describe('contact-links', () => {
  it('Telegram: @, t.me va to‘liq havola bir xil nomga keladi', () => {
    for (const v of ['@navoiy_gilam', 'navoiy_gilam', 't.me/navoiy_gilam', 'https://t.me/navoiy_gilam/']) {
      expect(normalizeSocial('telegram', v)).toBe('navoiy_gilam');
    }
  });

  it('Instagram, TikTok, YouTube, Facebook — havoladan nom ajratiladi', () => {
    expect(normalizeSocial('instagram', 'https://www.instagram.com/navoiy.gilam/?hl=ru')).toBe('navoiy.gilam');
    expect(normalizeSocial('tiktok', 'https://www.tiktok.com/@navoiy.gilam')).toBe('navoiy.gilam');
    expect(normalizeSocial('youtube', 'youtube.com/@NavoiyGilam')).toBe('NavoiyGilam');
    expect(normalizeSocial('facebook', 'https://m.facebook.com/navoiy.gilam')).toBe('navoiy.gilam');
  });

  it('veb-sayt — domen, doim https', () => {
    const handle = normalizeSocial('website', 'http://www.Navoiy-Gilam.uz/');
    expect(handle).toBe('navoiy-gilam.uz');
    expect(socialUrl({ kind: 'website', handle: handle! })).toBe('https://navoiy-gilam.uz');
    expect(socialDisplay({ kind: 'website', handle: handle! })).toBe('navoiy-gilam.uz');
    expect(normalizeSocial('website', 'javascript:alert(1)')).toBeNull();
    expect(normalizeSocial('website', 'localhost')).toBeNull();
  });

  it('erkin URL va noto‘g‘ri nom QABUL QILINMAYDI', () => {
    expect(normalizeSocial('telegram', 'https://evil.example/login')).toBeNull();
    expect(normalizeSocial('telegram', 'abc')).toBeNull();
    expect(normalizeSocial('instagram', 'bad..name')).toBeNull();
  });

  it('ro‘yxat: noma‘lum tur, takror tur va buzilgan nom tashlanadi, tartib saqlanadi', () => {
    const links = sanitizeContactLinks({
      socials: [
        { kind: 'instagram', handle: '@navoiy.gilam' },
        { kind: 'myspace', handle: 'x' },
        { kind: 'telegram', handle: 't.me/navoiy_gilam' },
        { kind: 'instagram', handle: '@boshqa' },
        { kind: 'tiktok', handle: '' },
      ],
    });
    expect(links.socials).toEqual([
      { kind: 'instagram', handle: 'navoiy.gilam' },
      { kind: 'telegram', handle: 'navoiy_gilam' },
    ]);
  });

  it('eski shakl (telegram / instagram maydonlari) ro‘yxatga o‘tadi', () => {
    expect(sanitizeContactLinks({ telegram: 'navoiy_gilam', instagram: 'navoiy.gilam' }).socials).toEqual([
      { kind: 'telegram', handle: 'navoiy_gilam' },
      { kind: 'instagram', handle: 'navoiy.gilam' },
    ]);
  });

  it('telefonlar kanonik, takrorsiz va cheklangan; ko‘rinishda bo‘shliq bilan', () => {
    const links = sanitizeContactLinks({
      phones: ['90 123 45 67', '+998901234567', '998911112233', 'abc', '+998931112233', '+998941112233'],
    });
    expect(links.phones).toEqual(['+998901234567', '+998911112233', '+998931112233']);
    expect(links.phones.length).toBeLessThanOrEqual(CONTACT_PHONES_MAX);
    expect(prettyPhone('+998901234567')).toBe('+998 90 123 45 67');
  });

  it('bo‘sh yoki buzilgan qiymat — bo‘sh aloqa', () => {
    expect(sanitizeContactLinks(null)).toEqual({ phones: [], socials: [] });
    expect(sanitizeContactLinks({ phones: 'x', socials: 5 })).toEqual({ phones: [], socials: [] });
  });
});
