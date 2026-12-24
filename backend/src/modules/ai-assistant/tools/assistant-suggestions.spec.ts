import {
  isSupportedSuggestion,
  splitSuggestions,
} from './assistant-suggestions';

describe('taklif savollar', () => {
  it('belgidan keyingi qatorlar ajratiladi, javob tozalanadi', () => {
    const r = splitSuggestions(
      'Bugun **3 ta** buyurtma kechikkan.\n\n[[savollar]]\n- Kim sabab?\n2. #2 ni shoshilinch qil\n«Mijozga qo‘ng‘iroq rejala»',
    );
    expect(r.answer).toBe('Bugun **3 ta** buyurtma kechikkan.');
    expect(r.suggestions).toEqual([
      'Kim sabab?',
      '#2 ni shoshilinch qil',
      'Mijozga qo‘ng‘iroq rejala',
    ]);
  });

  it('belgi bo‘lmasa javob o‘zgarmaydi', () => {
    expect(splitSuggestions(' Salom ')).toEqual({
      answer: 'Salom',
      suggestions: [],
    });
  });

  it('ko‘pi bilan 3 ta, takror va juda uzuni tashlanadi', () => {
    const long = 'a'.repeat(120);
    const r = splitSuggestions(
      `Javob\n[[SAVOLLAR]]\nA bir | A bir | ${long} | B ikki | C uch | D to‘rt`,
    );
    expect(r.suggestions).toEqual(['A bir', 'B ikki', 'C uch']);
  });

  it('javobsiz faqat belgi bo‘lsa — matn javob bo‘lib qoladi', () => {
    expect(splitSuggestions('[[savollar]]\nNima?').suggestions).toEqual([]);
  });
});

describe('belgisiz [[…]] qatorlar (DeepSeek shakli)', () => {
  it('oxiridagi [[…]] qatorlar — taklif savollar, javobdan olinadi', () => {
    const r = splitSuggestions(
      "Hozir **3 ta** buyurtma kechikkan.\n\n[[#9 shoshilinch bo'lsa muddati o'zgaradimi?]]\n[[Yuvish navbatida nechta buyurtma bor?]]\n[[#9 ni kim yuvishi kerak edi?]]",
    );
    expect(r.answer).toBe('Hozir **3 ta** buyurtma kechikkan.');
    expect(r.suggestions).toEqual([
      "#9 shoshilinch bo'lsa muddati o'zgaradimi?",
      'Yuvish navbatida nechta buyurtma bor?',
      '#9 ni kim yuvishi kerak edi?',
    ]);
  });
  it('matn ichidagi [[…]] — tegilmaydi; faqat [[…]] bo‘lsa — javob o‘zi', () => {
    const t = 'Bu [[ichida]] gap.\nOxirgi qator.';
    expect(splitSuggestions(t)).toEqual({ answer: t, suggestions: [] });
    expect(splitSuggestions('[[Savol?]]').answer).toBe('[[Savol?]]');
  });
});

describe('qila olmaydigan amal taklifi tashlanadi', () => {
  it('buyurtmani yopish — yo‘q; mavjud amallar qoladi', () => {
    const { suggestions } = splitSuggestions(
      'Javob.\n[[savollar]]\nEslatmani 30 daqiqaga sur\nBuyurtmani yop\n#9 ni shoshilinch qil\nEslatmani bekor qil',
    );
    expect(suggestions).toEqual([
      'Eslatmani 30 daqiqaga sur',
      '#9 ni shoshilinch qil',
      'Eslatmani bekor qil',
    ]);
    expect(isSupportedSuggestion('Kassa nega manfiy?')).toBe(true);
    expect(isSupportedSuggestion('Ertangi rejam qanday?')).toBe(true);
  });
});
