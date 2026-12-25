import { directAnswerText } from '../ai-assistant.service';
import { ExpenseCategory } from '../../../common/enums';
import {
  expenseCategoryOf,
  isMoneyCommand,
  moneyKindOf,
  moneyMethodOf,
  parseMoneyAmounts,
  parseMoneyRequest,
} from './money-action-rules';

describe('parseMoneyAmounts — summa xodimning o‘z so‘zidan', () => {
  it.each([
    ['bugun 85 000 benzinga ketdi', [85_000]],
    ['85000 benzin', [85_000]],
    ['85.000 so‘m', [85_000]],
    ['85 ming benzinga', [85_000]],
    ['85k taksi', [85_000]],
    ['1,5 mln ijara', [1_500_000]],
    ['1 mln 200 ming ijara', [1_200_000]],
    ['3 150 000 so‘m ijara', [3_150_000]],
    ['500 so‘m paket', [500]],
    ['200 тыс аренда', [200_000]],
  ])('%s', (text, expected) => {
    expect(parseMoneyAmounts(text)).toEqual(expected);
  });

  it('buyurtma raqami, o‘lcham, soat, telefon va kichik son — summa emas', () => {
    expect(parseMoneyAmounts('№ 12 qarzidan 200 000 naqd oldim')).toEqual([
      200_000,
    ]);
    expect(parseMoneyAmounts('#1500 ga havola yubor')).toEqual([]);
    expect(parseMoneyAmounts('3x4 gilam 2 ta, soat 15:30 da')).toEqual([]);
    expect(parseMoneyAmounts('+998 90 123 45 67 ga 50 000 ber')).toEqual([
      50_000,
    ]);
  });

  it('ikki xil summa — ikkalasi qaytadi (karta chiqmaydi, aniqlashtiriladi)', () => {
    expect(parseMoneyAmounts('benzinga 85 000, taksiga 20 000')).toEqual([
      85_000, 20_000,
    ]);
  });
});

describe('moneyKindOf — qaysi amal', () => {
  it('qarz va havola xarajatdan oldin', () => {
    expect(moneyKindOf('№ 12 qarzini to‘ladi 200 000')).toBe('debt');
    expect(moneyKindOf('qarzidan 100 000 naqd oldim')).toBe('debt');
    expect(moneyKindOf('№ 12 ga to‘lov havolasini yubor')).toBe('pay_link');
    expect(moneyKindOf('click havola yubor № 5')).toBe('pay_link');
    expect(moneyKindOf('85 000 benzinga ketdi')).toBe('expense');
    expect(moneyKindOf('xarajat yoz: 40 000 tushlik')).toBe('expense');
  });

  it('oddiy savol — amal emas', () => {
    expect(moneyKindOf('bugungi tushum qancha?')).toBeNull();
    expect(moneyKindOf('qarzdorlar kim?')).toBeNull();
  });
});

describe('xarajat turi va to‘lov usuli', () => {
  it('kalit so‘zdan tur; topilmasa — boshqa', () => {
    expect(expenseCategoryOf('85 000 benzinga ketdi')).toBe(
      ExpenseCategory.FUEL,
    );
    expect(expenseCategoryOf('poroshok oldik 120 000')).toBe(
      ExpenseCategory.CHEMICALS,
    );
    expect(expenseCategoryOf('ijara 3 mln')).toBe(ExpenseCategory.RENT);
    expect(expenseCategoryOf('Umidga oylik 2 mln')).toBe(
      ExpenseCategory.SALARY,
    );
    expect(expenseCategoryOf('skotch 15 000')).toBe(ExpenseCategory.OTHER);
  });

  it('usul: aytilmasa naqd, Click aniq, karta/o‘tkazma — bu yerda emas', () => {
    expect(moneyMethodOf('200 000 oldim')).toBe('cash');
    expect(moneyMethodOf('click orqali 200 000')).toBe('click');
    expect(moneyMethodOf('kartaga o‘tkazdi 200 000')).toBe('other');
  });

  it('cho‘ntakdan to‘lov va izoh', () => {
    const r = parseMoneyRequest('o‘z pulimdan 40 000 tushlikka ketdi');
    expect(r).toMatchObject({
      kind: 'expense',
      amounts: [40_000],
      pocket: true,
      category: ExpenseCategory.FOOD,
    });
    expect(r?.note).toBe('o‘z pulimdan 40 000 tushlikka ketdi');
  });
});

describe('isMoneyCommand — buyruq, tahlil savoli emas', () => {
  it('summa bilan buyruq — ha; savol — yo‘q', () => {
    expect(isMoneyCommand('85 000 benzinga ketdi')).toBe(true);
    expect(isMoneyCommand('№ 12 qarzidan 200 000 naqd oldim')).toBe(true);
    expect(isMoneyCommand('№ 12 ga to‘lov havolasini yubor')).toBe(true);
    expect(isMoneyCommand('bu oy qancha xarajat bo‘ldi?')).toBe(false);
    expect(isMoneyCommand('kecha qancha pul ketdi')).toBe(false);
    expect(isMoneyCommand('xarajatlar ro‘yxatini ko‘rsat')).toBe(false);
    expect(isMoneyCommand('to‘lov havolasini qanday yuboraman?')).toBe(false);
  });
});

describe('directAnswerText — pul buyrug‘iga modelsiz javob', () => {
  it('karta bor — «bosilmaguncha yozilmaydi»; yo‘q — sabab', () => {
    const card = { proposals: [{} as never], rejected: [] };
    expect(directAnswerText(card, 'uz')).toContain(
      'Bosilmaguncha hech narsa yozilmaydi',
    );
    expect(directAnswerText(card, 'ru')).toContain('«Выполнить»');
    expect(
      directAnswerText({ proposals: [], rejected: ['Summa aytilmagan'] }, 'uz'),
    ).toBe('Karta tayyorlanmadi: Summa aytilmagan.');
  });
});

describe('pul QAYSI tomonga (2026-12-25)', () => {
  it.each([
    'Kamola 100 ming berib ketdi',
    'Kamola Nazarova 200 ming berdi',
    'Dilnozadan 100 ming oldim',
    'Kamola bir yarim million berdi',
    'Jasur Aliyevdan 100 ming oldim',
    'usta 200 ming berib ketdi',
  ])('«%s» — bizga keldi, hech qachon chiqim emas', (text) => {
    expect(moneyKindOf(text)).toBe('debt');
  });
  it.each([
    '№ 13 dan 408 ming click orqali tushdi',
    '№ 10 dan 204 ming oldim',
    '№ 12 mijozi 100 ming berib ketdi',
  ])('«%s» — buyurtma to‘lovi', (text) => {
    expect(moneyKindOf(text)).toBe('order_payment');
  });
  it.each([
    'benzinga 150 ming ketdi',
    'Bekzodga benzinga 100 ming berdim',
    'svetga 300 ming to‘ladik',
    'hozir 45 ming choyga ketdi',
    'usta 200 ming berdim',
    'Umid ustaga 200 ming berdi',
    'yo‘l kira 20 ming',
  ])('«%s» — chiqim', (text) => {
    expect(moneyKindOf(text)).toBe('expense');
  });
  it.each([
    'kassadan 1 million oldim',
    'Bekzod 300 ming topshirdi',
    'Bekzod 300 ming olib keldi',
    'Umidning oyligini 2 million qil',
  ])('«%s» — karta yo‘q', (text) => {
    expect(['debt', 'expense']).not.toContain(moneyKindOf(text));
  });
});
