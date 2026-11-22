import {
  SERVICE_TEMPLATES,
  guessItemKind,
  guessItemName,
  localizedService,
  sanitizeServiceTranslations,
} from './service-catalog';

describe('Xizmat ≠ buyum', () => {
  it('eski nomdan buyum nomi va turi', () => {
    expect(guessItemName('Gilam yuvish')).toBe('Gilam');
    expect(guessItemName('ko‘rpa yuvish')).toBe('Ko‘rpa');
    expect(guessItemName('Palos')).toBe('Palos');
    expect(guessItemKind('Palos yuvish')).toBe('carpet');
    expect(guessItemKind('Divan tozalash')).toBe('sofa');
    expect(guessItemKind('Mashina')).toBe('other');
  });

  it('mijoz tilida: kiritilgani, bo‘lmasa o‘zbekchasi', () => {
    const s = {
      name: 'Gilam yuvish',
      itemName: 'Gilam',
      description: 'Uz tavsif',
      translations: { ru: { itemName: 'Ковёр' } },
    };
    expect(localizedService(s, 'ru')).toEqual({ name: 'Gilam yuvish', itemName: 'Ковёр', description: 'Uz tavsif' });
    expect(localizedService(s, 'en').itemName).toBe('Carpet');
    expect(localizedService({ name: 'Parda yuvish' }, 'uz').itemName).toBe('Parda');
  });

  it('tarjimasiz xizmatda lug‘at: Gilam → Ковёр, kiritilgani ustun', () => {
    expect(localizedService({ name: 'Gilam yuvish', itemName: 'Gilam' }, 'ru').itemName).toBe('Ковёр');
    expect(localizedService({ name: 'Ko‘rpacha yuvish' }, 'en').itemName).toBe('Kurpacha');
    expect(
      localizedService({ name: 'Gilam yuvish', translations: { ru: { itemName: 'Ковры' } } }, 'ru').itemName,
    ).toBe('Ковры');
    expect(localizedService({ name: 'Mashina yuvish' }, 'ru').itemName).toBe('Mashina');
    expect(localizedService({ name: 'Gilam yuvish' }, 'uz').itemName).toBe('Gilam');
  });

  it('tarjimalar tozalanadi: noma’lum til va bo‘sh qator tashlanadi', () => {
    expect(
      sanitizeServiceTranslations({ ru: { name: '  Стирка  ', x: 1 }, de: { name: 'X' }, en: { name: ' ' } }),
    ).toEqual({ ru: { name: 'Стирка', itemName: null, description: null } });
  });
});

const SERVICE_ITEM_NAMES_RE = SERVICE_TEMPLATES.map((t) => t.itemName).join('|');

describe('Tayyor xizmat shablonlari', () => {
  it('kalitlar va nomlar takrorlanmaydi', () => {
    expect(new Set(SERVICE_TEMPLATES.map((t) => t.key)).size).toBe(SERVICE_TEMPLATES.length);
    expect(new Set(SERVICE_TEMPLATES.map((t) => t.name)).size).toBe(SERVICE_TEMPLATES.length);
  });

  it('narx va tarif YO‘Q — faqat korxonaniki', () => {
    for (const t of SERVICE_TEMPLATES) {
      expect(Object.keys(t)).not.toEqual(expect.arrayContaining(['pricePerUnit']));
      expect(Object.keys(t)).not.toEqual(expect.arrayContaining(['washerRate']));
    }
  });

  it('tavsifda va’da yo‘q: muddat, chegirma, yuvish usuli, raqam', () => {
    const bad = /qo['‘]lda|kimyo|24 soat|\d+\s*(soat|kun)|chegirma|kafolat|bepul|вручную|скидк|гарант|бесплат|by hand|discount|guarantee|free/i;
    for (const t of SERVICE_TEMPLATES) {
      const texts = [t.description, t.translations.ru?.description, t.translations.en?.description];
      for (const text of texts) {
        expect(text).toBeTruthy();
        expect(text).not.toMatch(bad);
      }
      expect(t.translations.ru?.name && t.translations.en?.name).toBeTruthy();
    }
  });

  it('har xizmat tavsifi O‘ZIGA XOS — bir xil qolip emas', () => {
    // «X sexda yuviladi va quritiladi. Narx … bo‘yicha.» — foydalanuvchi rad etgan.
    const firstSentence = (d: string) => d.replace(new RegExp(SERVICE_ITEM_NAMES_RE, 'gi'), '').split('.')[0].trim();
    const heads = SERVICE_TEMPLATES.map((t) => firstSentence(t.description));
    expect(new Set(heads).size).toBe(heads.length);
    for (const t of SERVICE_TEMPLATES) expect(t.description.length).toBeGreaterThan(60);
  });

  it('o‘zbek matnida kirill harfi yo‘q (aralash yozuv)', () => {
    for (const t of SERVICE_TEMPLATES) {
      expect(`${t.name} ${t.itemName} ${t.description}`).not.toMatch(/[а-яё]/i);
    }
  });
});
