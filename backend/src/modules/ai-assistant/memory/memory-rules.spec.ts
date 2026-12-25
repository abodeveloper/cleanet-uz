import { memoriesAbout, parseMemoryAsk, sameMemory } from './memory-rules';

const saved = (m: string) => {
  const a = parseMemoryAsk(m);
  return a?.kind === 'save' ? a.text : a?.kind;
};

describe('«eslab qol» — modelsiz', () => {
  it.each([
    ['Eslab qol: javobni qisqa yoz', 'Javobni qisqa yoz'],
    [
      'Shuni eslab qol, men ertalab hisobotni so‘rayman',
      'Men ertalab hisobotni so‘rayman',
    ],
    ['Men kassani o‘zim yopaman, eslab qol.', 'Men kassani o‘zim yopaman'],
    ['Javobni jadvalsiz yoz, buni eslab qolgin', 'Javobni jadvalsiz yoz'],
    ['Эслаб қол: жавобни қисқа ёз', 'Жавобни қисқа ёз'],
    ['Запомни: отвечай коротко', 'Отвечай коротко'],
    ['Remember that I work until 6', 'I work until 6'],
    ['Meni Abdulloh aka deb chaqir', 'Meni Abdulloh aka deb chaqir'],
    ['Bundan keyin meni Abbos deb chaqirgin', 'Meni Abbos deb chaqir'],
  ])('%s', (message, text) => expect(saved(message)).toBe(text));

  it.each([
    ['Eslab qol', 'what'],
    ['buni eslab qol', 'what'],
    ['Ertaga Sardorga qo‘ng‘iroq qilishni eslab qol', 'reminder'],
    ['Keyingi safar ham ismimni eslab qol', 'name'],
    ['Ismimni eslab qol', 'name'],
    ['Запомни моё имя', 'name'],
    ['Eslab qol: parolim 12345', 'secret'],
    ['Eslab qol karta raqamim 8600 1234 5678 9012', 'secret'],
    ['Nimalarni eslab qolgansan?', 'list'],
    ['Men haqimda nimalarni eslab qolding', 'list'],
    ['Xotirangda nima bor?', 'list'],
    ['Xotirangni ko‘rsat', 'list'],
    ['Hammasini unut', 'forget_all'],
    ['Hisobot haqidagi gapni unut', 'forget'],
    ['Buni unut', 'forget'],
  ])('%s → %s', (message, kind) =>
    expect(parseMemoryAsk(message)?.kind).toBe(kind),
  );

  it.each([
    'Eslab qoldingmi?',
    'Bugun nechta buyurtma bor?',
    'Ertaga soat 9 da eslat: Sardorga qo‘ng‘iroq',
    'Mijoz kartasini unutibdi',
    'Men kimman?',
    'Meni kim chaqirdi?',
    '№ 12 ni tezkor qil',
  ])('%s — boshqa ish', (message) =>
    expect(parseMemoryAsk(message)).toBeNull(),
  );

  it('murojaat ismi bitta; qaysi gapni unutish', () => {
    expect(
      sameMemory('Meni Abdulloh deb chaqir', 'Meni Abbos deb chaqir'),
    ).toBe(true);
    expect(sameMemory('Qisqa yoz', 'qisqa yoz.')).toBe(true);
    const rows = [{ text: 'hisobotni qisqa yoz' }, { text: 'jadval chizma' }];
    expect(memoriesAbout('hisobot haqidagi gapni', rows)).toEqual([rows[0]]);
    expect(memoriesAbout('mashinani', rows)).toEqual([]);
  });
});
