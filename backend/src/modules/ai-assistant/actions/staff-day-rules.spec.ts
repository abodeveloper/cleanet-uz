import { isActionRequest } from './assistant-actions';
import { parseAbsence, parseLeadAssign } from './staff-day-rules';

describe('kelmadi', () => {
  it.each([
    ['Umid bugun kelmaydi, kasal', 'sick', 0],
    ['Умид бугун келмайди, касал', 'sick', 0],
    ['Умид сегодня не придёт, болеет', 'sick', 0],
    ['Umid kecha kelmadi, sababsiz', 'unexcused', -1],
    ['Umid ishga chiqmadi, javob olgan edi', 'leave', 0],
    ['Umid ertaga kelmaydi, kasal', 'sick', null],
    ['Umid kelmadi deb yozib qo‘y', null, 0],
  ])('«%s»', (q, kind, day) => {
    expect(parseAbsence(q)).toEqual({ kind, day });
    expect(isActionRequest(q)).toBe(true);
  });

  it.each([
    'Kim kelmadi',
    'Umid nega kelmadi, kasalmi?',
    'mijoz kelmadi',
    'Umidga eslat: kasal bo‘lsa kelmaydi',
    'Umid kasal',
  ])('«%s» — belgilash buyrug‘i emas', (q) =>
    expect(parseAbsence(q)).toBeNull(),
  );
});

describe('murojaatni berish', () => {
  const staff = [
    { id: 'j', name: 'Jasur Toshmatov' },
    { id: 'n', name: 'Nilufar Xolmatova' },
  ];
  const parse = (q: string) => {
    const r = parseLeadAssign(q, staff);
    return r && [r.to === 'me' ? 'me' : r.to.map((p) => p.id), r.rest];
  };

  it('kimga va kimning murojaati ajraladi', () => {
    expect(parse('Kamola murojaatini Jasurga ber')).toEqual([
      ['j'],
      'Kamola murojaatini ber',
    ]);
    expect(parse('Kamola murojaatini Jasur Toshmatovga ber')).toEqual([
      ['j'],
      'Kamola murojaatini ber',
    ]);
    // Mijozning ismi ham Jasur: «-ga» faqat xodimda.
    expect(parse('Jasur murojaatini Nilufarga ber')).toEqual([
      ['n'],
      'Jasur murojaatini ber',
    ]);
    expect(parse('Kamola murojaatini menga ber')?.[0]).toBe('me');
    expect(parse('Kamola murojaatini Alisherga ber')?.[0]).toEqual([]);
  });

  it.each(['Murojaatlar kimga berilgan', 'Kamola murojaati nima bo‘ldi'])(
    '«%s» — savol',
    (q) => expect(parseLeadAssign(q, staff)).toBeNull(),
  );
});
