import { urgentReasonOf } from './action-text.util';
import {
  hasPronoun,
  withSubject,
  listedOrders,
  withListedOrder,
} from './pronoun-rules';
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

describe('«birinchisi» — oldingi javobdagi ro‘yxat qatori', () => {
  const table = [
    'Hozir 3 ta buyurtma kechikkan, eng og‘iri № 10.',
    '| Buyurtma | Kechikish |',
    '|---|---|',
    '| № 1 | 9 kun |',
    '| № 10 | 7 kun |',
    '| № 3 | 6 kun |',
    'Tavsiya: № 3 mijoziga qo‘ng‘iroq qiling.',
  ].join('\n');

  it.each([
    ['birinchisini shoshilinch qil', '№ 1 ni shoshilinch qil'],
    ['ikkinchisi nega kechikdi', '№ 10 nega kechikdi'],
    ['Uchinchisiga Bekzodni biriktir', '№ 3 ga Bekzodni biriktir'],
    ['2-sining telefonini ber', '№ 10 ning telefonini ber'],
    ['биринчисини шошилинч қил', '№ 1 ни шошилинч қил'],
  ])('%s → %s', (said, want) => {
    expect(withListedOrder(said, table)).toBe(want);
  });

  it.each([
    'to‘rtinchisini shoshilinch qil',
    'birinchi navbatda nima qilay',
    'ikkinchi buyurtmani shoshilinch qil',
    '№ 5 ni birinchisidan oldin yuv',
    'yangi buyurtma och',
  ])('taxmin qilinmaydi: %s', (said) => {
    expect(withListedOrder(said, table)).toBe(said);
  });

  it('ro‘yxat bo‘lmasa yoki qatorda ikki raqam bo‘lsa — tartib yo‘q', () => {
    expect(listedOrders('№ 1 va № 2 kechikyapti')).toEqual([]);
    // Jadval ostidagi izohda bir necha raqam — jadval tartibi buzilmaydi.
    expect(
      listedOrders(`${table}\n- Ikkitasi (№ 1, № 3) navbatda qotgan.`),
    ).toEqual(['1', '10', '3']);
    expect(listedOrders('- № 1 va № 2 Umidda\n- № 3 Bekzodda')).toEqual([]);
    expect(listedOrders('1. № 7 — tayyor\n2. № 9 — yo‘lda')).toEqual([
      '7',
      '9',
    ]);
  });
});

describe('shoshilinchlik sababi', () => {
  it.each([
    '№ 12 ni shoshilinch qil',
    '12-buyurtmani shoshilinch deb belgila',
    '№ 12 ни шошилинч қилинг',
    'сделай № 12 срочным',
  ])('buyruqning o‘zi sabab emas: %s', (said) => {
    expect(urgentReasonOf(said)).toContain('Sabab aytilmadi');
  });
  it('aytilgan sabab to‘liq qoladi', () => {
    const said = '№ 12 ni shoshilinch qil, ertaga to‘yi bor';
    expect(urgentReasonOf(said)).toBe(said);
  });
});
