import { ExpenseCategory } from '../../../common/enums';
import { isActionRequest } from './assistant-actions';
import { directCommandOf } from './direct-command';
import { matchPending, parseApproval } from './approval-rules';

describe('chiqim va kechishga qaror — gapni tushunish', () => {
  it.each([
    ['Bekzodning benzin chiqimini tasdiqla', 'expense', true],
    ['Бекзоднинг чиқимини тасдиқла', 'expense', true],
    ['подтверди расход Бекзода на бензин', 'expense', true],
    ['85 ming benzin chiqimini tasdiqla', 'expense', true],
    ['№ 12 kechishini tasdiqla', 'waiver', true],
    ['№ 12 kechishini rad et: mijoz pul beraman degan', 'waiver', false],
    ['Bekzodning chiqimini rad et: chek yo‘q', 'expense', false],
  ])('«%s»', (q, kind, accept) => {
    expect(parseApproval(q)).toMatchObject({ kind, accept });
    expect(isActionRequest(q)).toBe(true);
    // Yangi chiqim yozish yoki buyurtmani bekor qilish bo'lib ketmasin.
    expect(directCommandOf(q, [])).toBeNull();
  });

  it('summa, turi, raqam va sabab', () => {
    expect(parseApproval('85 ming benzin chiqimini tasdiqla')).toMatchObject({
      amounts: [85000],
      category: ExpenseCategory.FUEL,
    });
    expect(
      parseApproval('№ 12 kechishini rad et: 5 000 chegirma berilgan'),
    ).toMatchObject({
      orderNumber: 12,
      amounts: [],
      reason: '5 000 chegirma berilgan',
    });
  });

  it('«hammasini» — alohida belgi', () => {
    expect(parseApproval('hamma chiqimlarni tasdiqla')?.all).toBe(true);
    expect(parseApproval('Bekzodning chiqimini tasdiqla')?.all).toBe(false);
  });

  it.each([
    'Tasdiq kutayotgan chiqimlar bormi',
    'Chiqim qachon tasdiqlangan',
    'Chiqim tasdiqlandi',
    'Kim chiqimni tasdiqlaydi',
    'Benzinga 85 ming ketdi',
    'Umidga ertaga eslat: chiqimni tasdiqla',
    '№ 12 ni tasdiqla',
  ])('«%s» — qaror emas', (q) => expect(parseApproval(q)).toBeNull());
});

describe('qaysi so‘rov ekani', () => {
  const staff = [
    { id: 'b', name: 'Bekzod Ergashev' },
    { id: 'a', name: 'Aziz Qodirov' },
  ];
  const rows = [
    {
      id: '1',
      amount: 85000,
      byId: 'b',
      byName: 'Bekzod Ergashev',
      category: 'fuel',
    },
    {
      id: '2',
      amount: 20000,
      byId: 'b',
      byName: 'Bekzod Ergashev',
      category: 'food',
    },
  ];
  const pick = (q: string, list = rows) =>
    matchPending(q, parseApproval(q)!, list, staff).map((r) => r.id);

  it('turi, summasi yoki odami bo‘yicha', () => {
    expect(pick('Bekzodning benzin chiqimini tasdiqla')).toEqual(['1']);
    expect(pick('20 minglik chiqimni tasdiqla')).toEqual(['2']);
    expect(pick('Bekzodning chiqimini tasdiqla')).toEqual(['1', '2']);
  });

  it('boshqa odam aytilsa, yagona so‘rov ham olinmaydi', () => {
    const one = [rows[0]];
    expect(pick('Azizning chiqimini tasdiqla', one)).toEqual([]);
    expect(pick('Aziz chiqimini tasdiqla', one)).toEqual([]);
    expect(pick('Sherzodning chiqimini tasdiqla', one)).toEqual([]);
    expect(pick('Bekzod Rahimovning chiqimini tasdiqla', one)).toEqual([]);
    expect(pick('90 ming benzin chiqimini tasdiqla', one)).toEqual([]);
    expect(pick('haydovchining chiqimini tasdiqla', one)).toEqual(['1']);
  });

  it('kechish buyurtma raqami bo‘yicha', () => {
    const w = [
      { id: '7', amount: 8000, byId: 'b', byName: 'Bekzod', orderNumber: 7 },
      { id: '12', amount: 8000, byId: 'b', byName: 'Bekzod', orderNumber: 12 },
    ];
    const q = '№ 12 kechishini tasdiqla';
    expect(
      matchPending(q, parseApproval(q)!, w, staff).map((r) => r.id),
    ).toEqual(['12']);
  });
});
