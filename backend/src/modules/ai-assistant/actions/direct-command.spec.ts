import type { GeminiTurn } from '../gemini.client';
import { spokenAmountsToDigits } from './action-text.util';
import { ASK_IDS, askIdOf, askText, directCommandOf } from './direct-command';
import { parseMoneyRequest } from './money-action-rules';
import {
  cancelCategoryOf,
  newCustomerNameOf,
  parseCancelRequest,
  parseCreateOrder,
} from './order-action-rules';

const kind = (m: string, h: GeminiTurn[] = []) =>
  directCommandOf(m, h)?.kind ?? null;

describe('buyruqni tanish (modelsiz)', () => {
  // Birinchi beshtasi — xodimlarning haqiqiy gaplari (jurnal, 2026-12-15):
  // hammasiga AI «men buyurtma yaratmayman» degan edi.
  it.each([
    'yangi buyurtma yarat',
    'Yangi buyurtma bor shuni yaratib ber',
    'yangi buyurtma yaratib berolasanmi ?',
    '901235666 raqamiga buyurtma yaratish kerak',
    'ha tugri bu yngi mijoz yarat unga yangi buyurtma',
    'Sardorga yangi buyurtma: 2 ta gilam',
    'буюртма оч Сардорга',
    'открой новый заказ для Камолы',
    'create a new order for Kamola',
  ])('buyurtma ochish: %s', (m) => expect(kind(m)).toBe('create_order'));

  it.each([
    '#452 ni bekor qil',
    '12 ni bekor qil narxi qimmat',
    '№ 12 ni bekor qil, mijoz ketdi',
    'buyurtmani bekor qiling',
    'отмени заказ № 12, клиент передумал',
  ])('bekor qilish: %s', (m) => expect(kind(m)).toBe('cancel_order'));

  it.each([
    'benzin 85 ming',
    '85 минг бензинга кетди',
    'svetga 300 ming berdim',
    'ellik ming benzinga ketdi',
    'Kamola qarzidan 200 ming berdi',
    '12-buyurtmaga havola yubor',
    'xarajat yoz benzin',
  ])('pul: %s', (m) => expect(kind(m)).toBe('money'));

  it.each([
    'Buyurtmani qanday bekor qilaman?',
    'bu oy 12 ta bekor qilingan buyurtma bor',
    '№ 12 kuzatuvini bekor qil',
    'eslatmani bekor qil',
    '№ 9 ni shoshilinchdan bekor qil',
    'Bugun qaysi buyurtmalar ochildi?',
    'buyurtmalar hisobotini yarat',
    '№ 12 buyurtmani och',
    'Nega sen yangi buyurtma yaratolmaysan',
    '№ 12 izohiga yoz: 200 000 to‘landi',
    'Umidga xabar yubor: 50 000 benzinga ketdi',
    'soat 10 da eslat: 85 000 benzinga berish',
    'bugun xarajat 500 mingdan oshdimi',
    'xarajat 1 mln dan oshsa ayt',
    'gilam narxi 20 ming',
  ])('buyruq emas: %s', (m) => expect(kind(m)).toBeNull());

  it('savolga javob — buyruqning davomi; mavzu almashsa — oddiy savol', () => {
    const h: GeminiTurn[] = [
      { role: 'user', text: 'yangi buyurtma och' },
      { role: 'assistant', text: askText({ id: 'create_customer' }, 'ru') },
    ];
    expect(directCommandOf('90 123 56 66', h)).toMatchObject({
      kind: 'create_order',
      command: 'yangi buyurtma och',
      answers: [{ ask: 'create_customer', text: '90 123 56 66' }],
    });
    expect(kind('Bugun qancha tushum bo‘ldi?', h)).toBeNull();
    expect(kind('kerak emas', h)).toBeNull();
    // Yangi buyruq eskisini bekor qiladi.
    expect(kind('85 000 benzinga ketdi', h)).toBe('money');
  });

  it('«unga» — oldingi gapdagi raqam', () => {
    const c = directCommandOf('unga yangi buyurtma yarat', [
      { role: 'user', text: '901235666 kim?' },
      { role: 'assistant', text: 'Bunday mijoz topilmadi.' },
    ]);
    expect(c?.context?.phone).toBe('+998901235666');
  });

  it('har savol 4 tilda qayta taniladi', () => {
    for (const id of ASK_IDS) {
      for (const l of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
        expect(askIdOf(askText({ id, options: ['a'] }, l))).toBe(id);
      }
    }
  });
});

describe('buyurtma so‘zlari', () => {
  it('ochish: telefon, tur, izoh', () => {
    expect(
      parseCreateOrder(
        'Yangi mijoz Aziz Karimov 901234567 ga tezkor buyurtma och, 3 ta ko‘rpa',
      ),
    ).toEqual({
      phone: '+998901234567',
      mode: 'workshop',
      pickup: 'driver',
      express: true,
      note: '3 ta ko‘rpa',
    });
    expect(parseCreateOrder('Kamolaga joyida yuvishga buyurtma och').mode).toBe(
      'on_site',
    );
    // Vaqt buyruq ichida aytilgan — yo'qolmasin.
    expect(
      parseCreateOrder('Sardorga ertaga soat 10 ga buyurtma och, 2 ta gilam')
        .note,
    ).toContain('ertaga soat 10');
  });

  it('yangi mijoz ismi — faqat aniq bo‘lsa', () => {
    expect(newCustomerNameOf('Aziz Karimovga yangi buyurtma och')).toBe(
      'Aziz Karimov',
    );
    expect(newCustomerNameOf('901234567 raqamiga buyurtma och')).toBeNull();
  });

  it('bekor qilish sababi: buyruqning o‘zi sabab bo‘lib yozilmaydi', () => {
    expect(parseCancelRequest('№ 12 ni bekor qil')).toEqual({
      orderRef: '12',
      reason: '',
      category: 'other',
    });
    expect(
      parseCancelRequest('mijoz rad etdi, 12-buyurtmani bekor qiling'),
    ).toEqual({
      orderRef: '12',
      reason: 'mijoz rad etdi',
      category: 'customer_refused',
    });
    expect(cancelCategoryOf('telefonga javob bermayapti')).toBe('no_contact');
    expect(cancelCategoryOf('ikki marta yozilgan')).toBe('entry_error');
  });
});

describe('summa va tur', () => {
  it('so‘z bilan aytilgan summa', () => {
    expect(spokenAmountsToDigits('ellik ming benzinga')).toBe('50000 benzinga');
    expect(spokenAmountsToDigits('bir yarim million')).toBe('1500000');
    expect(spokenAmountsToDigits('ikki yuz ellik ming')).toBe('250000');
    expect(spokenAmountsToDigits('uch kun, bir gilam')).toBe(
      'uch kun, bir gilam',
    );
  });

  it.each([
    ['1500-buyurtma qarzidan 200 ming oldim', 'debt', [200_000]],
    ['901234567 qarzidan 200 ming oldim', 'debt', [200_000]],
    ['3 ta gilamga 40 000 shampun ketdi', 'expense', [40_000]],
    ['№ 12 uchun 200 000 to‘landi', 'order_payment', [200_000]],
    ['1 mln 200 ming ijara', 'expense', [1_200_000]],
  ])('%s', (m, k, amounts) =>
    expect(parseMoneyRequest(m)).toMatchObject({ kind: k, amounts }),
  );
});
