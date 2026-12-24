import { extractOrderRef, spokenOrderToDigits } from './assistant-message.util';

describe('ovozda aytilgan buyurtma raqami', () => {
  it.each([
    ['o‘n ikkinchi buyurtma qayerda', '12'],
    ['O‘n ikkinchi buyurtmani ertaga soat 15 ga ko‘chir', '12'],
    ['yigirma beshinchi buyurtmaga Bekzodni biriktir', '25'],
    ['bir yuz yigirma uchinchi buyurtma tayyormi', '123'],
    ['buyurtma o‘n ikki qayerda', '12'],
    ['besh raqamli buyurtmani shoshilinch qil', '5'],
    ['ўн иккинчи буюртма қаерда', '12'],
  ])('«%s» → № %s', (q, n) => {
    expect(extractOrderRef(spokenOrderToDigits(q))).toBe(n);
  });

  it('kelishik qo‘shimchasi saqlanadi', () => {
    expect(spokenOrderToDigits('o‘n ikkinchi buyurtmani tezkor qil')).toBe(
      '№\u00a012 ni tezkor qil',
    );
  });

  it.each([
    'Sardorning birinchi buyurtmasi qachon bo‘lgan',
    'ikkinchi buyurtma ham kelsin',
    'bugun o‘n ikki buyurtma ochildi',
    'buyurtma ikki ta bo‘ldi',
    '№ 12 qayerda',
    'Bugun nechta buyurtma kechikkan?',
    'buyurtma summasi ikki yuz ming',
  ])('«%s» — o‘zgarmaydi', (q) => expect(spokenOrderToDigits(q)).toBe(q));
});
