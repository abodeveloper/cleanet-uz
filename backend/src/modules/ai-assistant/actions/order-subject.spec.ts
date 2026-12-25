import { isActionRequest } from './assistant-actions';
import { directCommandOf } from './direct-command';
import { parseOrderChange } from './order-change-rules';
import {
  isTypeChange,
  namesSomeone,
  phoneSaidWith,
  talkedOrder,
} from './order-subject';

const bot = (text: string) => ({ role: 'assistant' as const, text });
const me = (text: string) => ({ role: 'user' as const, text });

describe('jonli gapdagi «tezkor»', () => {
  it.each([
    'Akrom Komilovning (№ 15) buyurtmasini tezkor xizmat ko‘rsatiladigan qilib belgilang.',
    '№ 15 buyurtmani tezkor buyurtma qilib qo‘ying',
    '№ 15 ni tezkor turga o‘tkazing',
    '№ 15 ga tezkor xizmat ko‘rsatishimiz kerak ekan',
    '№ 15 mijoziga tezkor xizmat ko‘rsating',
    '№ 15 ни тезкор хизмат қилиб белгила',
  ])('«%s»', (q) => {
    expect(parseOrderChange(q)).toEqual({ kind: 'type', to: 'express' });
    expect(isActionRequest(q)).toBe(true);
  });

  it.each([
    '№ 15 tezkor buyurtma narxini o‘zgartir',
    '№ 15 ga tezkor xizmat kerak emas',
    '№ 15 ga tezkor xizmat ko‘rsatib bo‘lmaydi',
    '№ 15 tezkor xizmat qilinganmi',
    'Tezkor buyurtmalarni ko‘rsat',
    'Tezkor xizmat qancha turadi',
  ])('«%s» — buyruq emas', (q) => {
    expect(isTypeChange(q)).toBe(false);
  });

  it('raqamsiz ham tur buyrug‘i, «oddiy qilib tushuntir» — emas', () => {
    expect(isActionRequest('Uni tezkorga o‘tkaz')).toBe(true);
    expect(isActionRequest('Yo‘q, uni oddiyga qaytar')).toBe(true);
    expect(isTypeChange('Buni oddiy qilib tushuntir')).toBe(false);
  });
});

describe('qaysi buyurtma haqida', () => {
  it('oxirgi tilga olingani; bir nechta bo‘lsa taxmin yo‘q', () => {
    const talk = [
      bot('№ 3 yopildi'),
      me('Rahmat'),
      bot('№ 15 ochildi'),
      me('Zo‘r'),
      bot('Yana?'),
    ];
    expect(talkedOrder(talk)).toBe('15');
    expect(talkedOrder([...talk, bot('№ 4 va № 9 kechikdi')])).toBeNull();
    expect(talkedOrder([])).toBeNull();
  });

  it('kimdir aytilgan bo‘lsa — suhbatdagisi emas', () => {
    expect(namesSomeone('Buyurtmani bekor qiling')).toBe(false);
    expect(namesSomeone('Uning buyurtmasini tezkor qil')).toBe(false);
    expect(namesSomeone('Sardorning buyurtmasini tezkor qil')).toBe(true);
    expect(namesSomeone('sardorning buyurtmasini tezkor qil')).toBe(true);
  });

  it('«Buyurtmani bekor qiling» — hozirgina gaplashilgani', () => {
    const talk = [me('Tasdiqlandimi?'), bot('Ha, № 15 ochilgan')];
    expect(
      directCommandOf('Buyurtmani bekor qiling', talk)?.context?.orderRef,
    ).toBe('15');
    expect(
      directCommandOf('Sardorning buyurtmasini bekor qil', talk)?.context,
    ).toBeUndefined();
    expect(
      directCommandOf('Buyurtmani bekor qilish kerak emas', talk),
    ).toBeNull();
  });

  it('telefon shu ism bilan aytilgan bo‘lsa qayta so‘ralmaydi', () => {
    const talk = [
      me('Akrom Komilov nomiga 93-527-61-91 raqamiga buyurtma ochish kerak.'),
      bot('Yana shularni bilsangiz, bitta xabarda yozing.'),
    ];
    expect(
      phoneSaidWith(
        'Karmana tumani, 31-uyga Akrom Komilovga buyurtma oching',
        talk,
      ),
    ).toMatch(/935276191$/);
    expect(phoneSaidWith('Sardorga buyurtma och', talk)).toBeNull();
    expect(phoneSaidWith('Yangi buyurtma och', talk)).toBeNull();
  });
});
