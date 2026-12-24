import { hasPronoun, withSubject } from './pronoun-rules';
import { parseAddressAsk, parsePhoneAsk } from './phone-ask';
import { isActionRequest } from './assistant-actions';

describe('«unga», «uni» — oldingi javobdagi yagona mijoz yoki buyurtma', () => {
  const s = { person: 'Sardor To‘rayev', order: '3' };
  it.each([
    [
      "unga ertaga 11 da qo'ng'iroq rejala",
      "Sardor To‘rayevga ertaga 11 da qo'ng'iroq rejala",
    ],
    ['shu mijozga yoz: gilami tayyor', 'Sardor To‘rayevga yoz: gilami tayyor'],
    ['uni shoshilinch qil', '№ 3 ni shoshilinch qil'],
    ['shu buyurtmani ertaga 15 ga ko‘chir', '№ 3 ni ertaga 15 ga ko‘chir'],
  ])('«%s»', (said, full) => {
    expect(withSubject(said, s)).toBe(full);
    expect(isActionRequest(full)).toBe(true);
  });
  it('noma’lum bo‘lsa taxmin qilinmaydi', () => {
    expect(
      withSubject('unga yoz: boramiz', { person: null, order: '3' }),
    ).toBeNull();
    expect(
      withSubject('uni bekor qil', { person: 'A', order: null }),
    ).toBeNull();
  });
  it('gap o‘rtasidagi yoki boshqa so‘z tegilmaydi', () => {
    for (const q of [
      'Umidga ayt unga yordam bersin',
      'universal shampun bormi',
      'uning telefonini ber',
    ]) {
      expect(hasPronoun(q)).toBe(false);
    }
  });
  it('bir ismli bo‘lsa telefon bilan', () => {
    expect(
      withSubject('unga yoz: boramiz', {
        person: '+998901112233',
        order: null,
      }),
    ).toBe('+998901112233 ga yoz: boramiz');
  });
});

describe('manzil so‘ralgani', () => {
  it.each([
    ['№ 10 mijozining manzili qayerda', '10', 0],
    ['Dilnoza Karimovaning adresini ber', null, 2],
    ['manzili qayerda', null, 0],
    ['где адрес № 6', '6', 0],
  ])('«%s»', (said, orderRef, n) => {
    const r = parseAddressAsk(said);
    expect(r).toMatchObject({ orderRef, address: true });
    expect(r?.tokens).toHaveLength(n);
    expect(parsePhoneAsk(said)).toBeNull();
  });
  it.each([
    'manzilini o‘zgartir Chilonzor 5',
    'korxona manzili qayerda',
    '№ 6 manzili xato',
    'manzil bo‘yicha qanday qidiraman',
  ])('«%s» — yo‘q', (said) => {
    expect(parseAddressAsk(said)).toBeNull();
  });
});
