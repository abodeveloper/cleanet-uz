import {
  SERVICE_TEMPLATES,
  composeVariant,
  setVariantParts,
  type ServiceTranslations,
  guessItemKind,
  guessItemName,
  localizedService,
  missingServiceTemplates,
  sanitizeServiceTranslations,
  serviceGroupKey,
  serviceItemName,
} from './service-catalog';

describe('Xizmat ≠ buyum', () => {
  it('eski nomdan buyum nomi va turi', () => {
    expect(guessItemName('Gilam yuvish')).toBe('Gilam');
    expect(guessItemName('ko‘rpa yuvish')).toBe('Ko‘rpa');
    expect(guessItemName('Palos')).toBe('Palos');
    expect(guessItemKind('Palos yuvish')).toBe('carpet');
    expect(guessItemKind('Divan tozalash')).toBe('sofa');
    expect(guessItemKind('Mashina')).toBe('other');
    expect(guessItemKind('Avto chexol yuvish')).toBe('car_seat');
    expect(guessItemKind('Yumshoq o‘yinchoq yuvish')).toBe('toy');
    expect(guessItemKind('Ko‘rpacha yuvish')).toBe('quilt');
    expect(guessItemKind('To‘shak yuvish')).toBe('mattress');
    expect(guessItemKind('Yostiq')).toBe('pillow');
  });

  it('mijoz tilida: kiritilgani, bo‘lmasa o‘zbekchasi', () => {
    const s = {
      name: 'Gilam yuvish',
      itemName: 'Gilam',
      description: 'Uz tavsif',
      translations: { ru: { itemName: 'Ковёр' } },
    };
    expect(localizedService(s, 'ru')).toEqual({
      name: 'Gilam yuvish',
      itemName: 'Ковёр',
      baseItemName: 'Ковёр',
      variantName: null,
      parts: null,
      description: 'Uz tavsif',
    });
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

describe('Buyumning turi', () => {
  const quilt = {
    name: 'Ko‘rpa yuvish (qalin)',
    itemName: 'Ko‘rpa',
    variantName: 'qalin',
    translations: { ru: { variantName: 'толстое' } },
  };

  it('to‘liq nom — turi qavsda; turi yo‘q bo‘lsa faqat buyum', () => {
    expect(serviceItemName(quilt)).toBe('Ko‘rpa (qalin)');
    expect(serviceItemName({ ...quilt, variantName: ' ' })).toBe('Ko‘rpa');
  });

  it('mijoz tilida: buyum lug‘atdan, turi tarjimadan, yo‘q bo‘lsa o‘zbekcha', () => {
    expect(localizedService(quilt, 'ru')).toMatchObject({
      itemName: 'Одеяло (толстое)',
      baseItemName: 'Одеяло',
      variantName: 'толстое',
    });
    expect(localizedService(quilt, 'en').itemName).toBe('Quilt (qalin)');
    // Turi o'chirilgach qolgan tarjima ko'rinmaydi.
    expect(localizedService({ ...quilt, variantName: null }, 'ru').itemName).toBe('Одеяло');
  });

  it('yig‘ish kaliti o‘zbekcha nomdan: tutuq va harf farqi yo‘q, tarjimasi bir xillar aralashmaydi', () => {
    expect(serviceGroupKey({ name: 'x', itemName: "KO'RPA" })).toBe(serviceGroupKey(quilt));
    expect(serviceGroupKey({ name: 'Adyol yuvish' })).not.toBe(serviceGroupKey(quilt));
  });

  it('tarjimada turi saqlanadi', () => {
    expect(sanitizeServiceTranslations({ ru: { variantName: ' толстое ' } }).ru?.variantName).toBe('толстое');
  });
});

describe('O‘lchami va turi', () => {
  it('bitta yozuvda: turi kichik harfda, qisqartma va yolg‘izi o‘zicha', () => {
    expect(composeVariant('2 kishilik', 'Qalin')).toBe('2 kishilik, qalin');
    expect(composeVariant('2 kishilik', 'IKEA')).toBe('2 kishilik, IKEA');
    expect(composeVariant(null, 'Qalin')).toBe('Qalin');
    expect(composeVariant(' ', '')).toBeNull();
  });

  it('to‘liq nom va tarjimasi qismlardan; tarjimasiz qism o‘zbekcha', () => {
    const s = {
      name: 'x',
      itemName: 'Adyol',
      translations: { ru: { sizeName: 'Двуспальный' } } as ServiceTranslations,
    };
    setVariantParts(s, '2 kishilik', 'Qalin');
    expect(localizedService(s, 'uz')).toMatchObject({
      itemName: 'Adyol (2 kishilik, qalin)',
      parts: { size: '2 kishilik', type: 'Qalin' },
    });
    expect(localizedService(s, 'ru')).toMatchObject({
      variantName: 'Двуспальный, qalin',
      parts: { size: 'Двуспальный', type: 'Qalin' },
    });
    setVariantParts(s, null, 'Qalin');
    expect(localizedService(s, 'ru')).toMatchObject({ variantName: 'Qalin', parts: null });
  });
});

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
    // Bir kategoriyaning turlari tavsifni ulashadi.
    const heads = SERVICE_TEMPLATES.filter((t) => t.main).map((t) => firstSentence(t.description));
    expect(new Set(heads).size).toBe(heads.length);
    for (const t of SERVICE_TEMPLATES) expect(t.description.length).toBeGreaterThan(60);
  });

  it('o‘zbek matnida kirill harfi yo‘q (aralash yozuv)', () => {
    for (const t of SERVICE_TEMPLATES) {
      expect(`${t.name} ${t.itemName} ${t.description}`).not.toMatch(/[а-яё]/i);
    }
  });
});

describe('Shablonda faqat korxonada yo‘qlari', () => {
  const left = (existing: Parameters<typeof missingServiceTemplates>[0]) =>
    missingServiceTemplates(existing).map((t) => t.key);

  it('yangi korxonaga egasi aytgan kategoriyalarning hammasi', () => {
    const names = new Set(missingServiceTemplates([]).map((t) => t.itemName));
    for (const n of ['Gilam', 'Parda', 'Matras', 'Ko‘rpa', 'Yostiq', 'Ko‘rpacha', 'To‘shak', 'Adyol', 'Avto chexol', 'Yumshoq o‘yinchoq']) {
      expect(names).toContain(n);
    }
  });

  it('turi yozilmagan xizmat — odatiy turning o‘zi; qolgan turlar taklif qilinadi', () => {
    const keys = left([{ name: 'Gilam yuvish', itemName: 'Gilam' }]);
    expect(keys).not.toContain('carpet.plain');
    expect(keys).toEqual(expect.arrayContaining(['carpet.silk', 'carpet.wool']));
  });

  it('bor tur va eski shablondagi alohida «Palos», «Ipak gilam» qayta chiqmaydi', () => {
    const keys = left([
      { name: "To'shak yuvish (1 Kishilik)", itemName: "To'shak", variantName: '1 Kishilik' },
      { name: 'Palos yuvish', itemName: 'Palos' },
      { name: 'Ipak gilam yuvish', itemName: 'Ipak gilam' },
      { name: 'Kreslo tozalash', itemName: 'Kreslo' },
    ]);
    for (const k of ['toshak.single', 'carpet.palas', 'carpet.silk', 'armchair.one']) expect(keys).not.toContain(k);
    expect(keys).toEqual(expect.arrayContaining(['toshak.double', 'carpet.plain']));
  });

  it('o‘lcham × tur: har juftlik alohida; kategoriya bor bo‘lsa umuman taklif qilinmaydi', () => {
    const blanket = left([]).filter((k) => k.startsWith('blanket.'));
    expect(blanket).toHaveLength(6);
    expect(blanket).toContain('blanket.double.thick');
    expect(left([{ name: 'x', itemName: 'Adyol', variantName: '1 kishilik' }]).some((k) => k.startsWith('blanket.'))).toBe(false);
  });

  it('har turning ru va en nomi bor', () => {
    for (const t of SERVICE_TEMPLATES.filter((x) => x.variantName)) {
      expect(t.translations.ru?.variantName && t.translations.en?.variantName).toBeTruthy();
    }
  });

  it('kategoriya bir marta; tavsif yuvish joyini aytmaydi — uni korxona tanlaydi', () => {
    const mains = SERVICE_TEMPLATES.filter((t) => t.main);
    expect(new Set(mains.map((t) => t.itemName)).size).toBe(mains.length);
    const place = /sexda|joyida|uyingizga|manzilingizga|в цехе|на месте|приед|workshop|in place|on site|comes to/i;
    for (const t of mains) {
      for (const text of [t.description, t.translations.ru?.description, t.translations.en?.description]) {
        expect(text).not.toMatch(place);
      }
    }
  });
});
