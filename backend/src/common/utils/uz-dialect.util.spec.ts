import { plainUzbek } from './uz-dialect.util';

describe('sheva → adabiy shakl', () => {
  it.each([
    [
      'ertan soat uchlarda Sardorga tel qilishni esimga sol',
      'ertaga soat uchlarda Sardorga tel qilishni eslat',
    ],
    [
      'Umidga ayting ertan ertaroq kesin',
      'Umidga ayting ertaga ertaroq kelsin',
    ],
    ['benzinga yuz elli ming ketvordi', 'benzinga yuz ellik ming ketdi'],
    ['moshinam buzulib qoldi', 'mashinam buzilib qoldi'],
    ['shampun qomadi', 'shampun qolmadi'],
    ['ertan chiqomiman ishga', 'ertaga chiqa olmayman ishga'],
    [
      'Kamola yuz ming berib ketuvdi, yozvoring',
      'Kamola yuz ming berib ketdi, yozing',
    ],
    ['klient uyida yogakan nima qivoray', "mijoz uyida yo'q ekan nima qilay"],
    ['telponini tashavoring', 'telefonini tashlang'],
    ['nechta zakaz kechikvotti', 'nechta zakaz kechikyapti'],
    ['ertan galib alib gating', 'ertaga kelib olib keting'],
    ['opketinglar', 'olib ketinglar'],
    ['moshinani yuvib qoysin', 'mashinani yuvib qoysin'],
    ['kir yuvish moshini buzulib qoldi', 'kir yuvish mashinasi buzilib qoldi'],
    ['№ 10 klientiga aytvoring', '№ 10 mijoziga ayting'],
    ['№ 10 klienti adresi qayoqda', '№ 10 mijozi adresi qayerda'],
    ['Jasurni gilomi bitdimi', 'Jasurni gilami tayyormi'],
    ['tushum bir mildan oshsa', 'tushum bir milliondan oshsa'],
    ['Umid bugun kemadi', 'Umid bugun kelmadi'],
    [
      'oka gilamni opkeb berila endi, qachon opkelasila',
      'oka gilamni olib kelib beringlar endi, qachon olib kelasizlar',
    ],
    ['yuvib berasilami', 'yuvib berasizlarmi'],
    ['gilamni opkeb bering', 'gilamni olib kelib bering'],
    ['Ertan opketish kere', 'Ertaga olib ketish kerak'],
    [
      'on ikkinchi zakazni tezlatvoring, toyi borakan',
      'on ikkinchi zakazni shoshilinch qiling, toyi bor ekan',
    ],
    ['эртан гиломни', 'эртага гиламни'],
  ])('%s', (said, want) => expect(plainUzbek(said)).toBe(want));

  it.each([
    'Devor oldidagi gilam qizil',
    'gilamning chetini kesin',
    'navbat menga galdi',
    'Olib keting, ertaga soat 10 da',
    'opam keldi, oper paytida',
    'Umidovga ayt',
    'moshxo‘rda pishirdik',
    'Milana opa keldi',
    'obuna muddati tugadi',
    'oila a’zolari bilan',
    'vasila opa keldi',
    'Завтра приезжайте',
  ])('adabiy va boshqa so‘zga tegilmaydi: %s', (said) =>
    expect(plainUzbek(said)).toBe(said),
  );
});
